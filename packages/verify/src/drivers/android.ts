import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

import {
  createAgentDeviceClient,
  ensureDaemon,
  formatPinnedRef,
} from "agent-device";
import type { CaptureSnapshotResult, SnapshotNode } from "agent-device";
import { Exit, Schema } from "effect";

import type { Driver, RunPorts, TargetValue } from "../journey.ts";

const devicePort = 43_100;

const app = "org.nativescript.effectui";

const apk = fileURLToPath(
  new URL("../../../../.verify/android/app.apk", import.meta.url)
);

const timeoutMs = 10_000;

const displaySize = "1080x2400";

const displayDensity = "420";

const LogPath = Schema.Struct({ path: Schema.String });

const adb = (...args: string[]): string =>
  execFileSync("adb", args, { encoding: "utf-8" }).trim();

const selector = (target: TargetValue): string =>
  `${target.label === undefined ? "text" : "label"}=${JSON.stringify(target.label ?? target.text ?? "")}`;

const normalizeSpace = (value: string): string =>
  value.replaceAll(/[  ]/gu, " ");

const weekdayNames = new Set([
  "Fr",
  "Fri",
  "Mo",
  "Mon",
  "Sa",
  "Sat",
  "Su",
  "Sun",
  "Th",
  "Thu",
  "Tu",
  "Tue",
  "We",
  "Wed",
]);

const textOf = (node: SnapshotNode): string =>
  normalizeSpace(
    node.label ??
      node.value ??
      node.text ??
      node.contentDescription ??
      node.identifier ??
      ""
  );

const centresOf = (nodes: readonly SnapshotNode[]) =>
  nodes
    .flatMap((node) =>
      node.rect === undefined
        ? []
        : [
            {
              bottom: node.rect.y + node.rect.height,
              cx: node.rect.x + node.rect.width / 2,
              cy: node.rect.y + node.rect.height / 2,
            },
          ]
    )
    .toSorted((a, b) => a.cx - b.cx)
    .filter(
      (centre, index, sorted) =>
        index === 0 ||
        Math.abs(centre.cx - (sorted[index - 1]?.cx ?? centre.cx)) > 8
    );

interface InkPixel {
  readonly row: number;
  readonly value: number;
  readonly x: number;
}

type Rect = NonNullable<SnapshotNode["rect"]>;

const inkRange = (pixels: readonly InkPixel[], box: Rect, textRect: Rect) => {
  const sorted = pixels
    .toSorted((a, b) => a.value - b.value)
    .map((pixel) => pixel.value);

  const bg = sorted[Math.floor(sorted.length / 2)] ?? 0;

  const left = textRect.x - box.x;

  const right = left + textRect.width;

  let top = Number.POSITIVE_INFINITY;

  let bottom = -1;

  for (const pixel of pixels) {
    if (pixel.x >= left && pixel.x < right && Math.abs(pixel.value - bg) > 90) {
      top = Math.min(top, pixel.row);

      bottom = Math.max(bottom, pixel.row);
    }
  }

  return { bottom, top };
};

const buttonAndTextRects = (
  start: SnapshotNode,
  nodes: readonly SnapshotNode[]
) => {
  const byIndex = new Map(nodes.map((n) => [n.index, n]));

  const children = new Map<number, SnapshotNode[]>();

  for (const candidate of nodes) {
    if (candidate.parentIndex !== undefined) {
      const siblings = children.get(candidate.parentIndex) ?? [];

      siblings.push(candidate);

      children.set(candidate.parentIndex, siblings);
    }
  }

  let textNode = start;

  const stack = [start];

  while (stack.length > 0) {
    const cur = stack.pop() ?? start;

    const { rect } = cur;

    const { rect: bestRect } = textNode;

    const area = rect === undefined ? 0 : rect.width * rect.height;

    const best = bestRect === undefined ? 0 : bestRect.width * bestRect.height;

    if (cur.rect !== undefined && area > 0 && area < best) {
      textNode = cur;
    }

    stack.push(...(children.get(cur.index) ?? []));
  }

  let box: Rect | undefined;

  let current: SnapshotNode | undefined = textNode;

  while (current !== undefined && box === undefined) {
    if (current.hittable === true && current.rect !== undefined) {
      box = current.rect;
    }

    current =
      current.parentIndex === undefined
        ? undefined
        : byIndex.get(current.parentIndex);
  }

  return { box, textRect: textNode.rect };
};

const ownTextOf = (node: SnapshotNode): string =>
  normalizeSpace(node.label ?? node.value ?? node.identifier ?? "");

export const createAndroidDriver = async ({
  apiPort,
}: RunPorts): Promise<Driver> => {
  const devices = adb("devices")
    .split("\n")
    .slice(1)
    .filter((line) => /\sdevice$/u.test(line))
    .map((line) => line.split(/\s+/u)[0] ?? "");

  const serial =
    process.env.VERIFY_ANDROID_SERIAL ??
    (devices.length === 1 ? devices[0] : undefined);

  if (serial === undefined) {
    throw new Error(
      `Expected one booted Android device, found ${devices.length}; set VERIFY_ANDROID_SERIAL`
    );
  }

  await ensureDaemon();

  const client = createAgentDeviceClient({
    session: `verify-${process.pid}-${crypto.randomUUID()}`,
  });

  adb("-s", serial, "shell", "wm", "size", displaySize);

  adb("-s", serial, "shell", "wm", "density", displayDensity);

  adb("-s", serial, "shell", "cmd", "alarm", "set-timezone", "Asia/Jakarta");
  const installer = createAgentDeviceClient();

  await installer.apps.reinstall({
    app,
    appPath: process.env.VERIFY_APK ?? apk,
    platform: "android",
    serial,
  });

  adb("-s", serial, "reverse", `tcp:${devicePort}`, `tcp:${apiPort}`);

  let opened = false;

  let logPath: string | undefined;

  const open = async (): Promise<void> => {
    await client.apps.open({
      app,
      platform: "android",
      relaunch: true,
      serial,
    });

    if (!opened) {
      opened = true;

      const logs = await client.observability.logs({ action: "start" });

      const decoded = Schema.decodeExit(LogPath)(logs);

      if (Exit.isSuccess(decoded)) {
        logPath = decoded.value.path;
      }
    }
  };

  const resolve = async (
    target: TargetValue,
    action: "click" | "expect" | "fill"
  ): Promise<{ node: SnapshotNode; ref: string }> => {
    const name = target.label ?? target.text ?? "";

    const candidatesOf = (nodes: SnapshotNode[]): SnapshotNode[] => {
      const byIndexOf = new Map(
        nodes.map((candidate) => [candidate.index, candidate])
      );

      const hiddenTextOf = (node: SnapshotNode): string => {
        const parts: string[] = [];

        for (const descendant of nodes) {
          if (
            descendant.index === node.index ||
            descendant.rect === undefined
          ) {
            continue;
          }

          if (descendant.rect.width !== 0 || (descendant.label ?? "") === "") {
            continue;
          }

          let parent = descendant.parentIndex;

          while (parent !== undefined && parent !== node.index) {
            parent = byIndexOf.get(parent)?.parentIndex;
          }

          if (parent === node.index) {
            parts.push(descendant.label ?? "");
          }
        }

        return parts.join("");
      };

      const exact =
        target.label === undefined
          ? nodes.filter((node) => ownTextOf(node) === normalizeSpace(name))
          : [];

      if (exact.length > 0) {
        return exact;
      }

      return nodes.filter((node) => {
        if (target.label === undefined) {
          const own = ownTextOf(node);

          const hidden = normalizeSpace(hiddenTextOf(node));

          const wanted = normalizeSpace(name);

          return (
            own.endsWith(`·${wanted}`) ||
            own.endsWith(` ${wanted}`) ||
            normalizeSpace(`${hidden}${own}`) === wanted ||
            normalizeSpace(`${own}${hidden}`) === wanted
          );
        }

        const accessible = node.contentDescription ?? node.label;

        return (
          accessible !== undefined &&
          (accessible === name || accessible.startsWith(`${name}. `))
        );
      });
    };

    const poll = async (deadline: number): Promise<CaptureSnapshotResult> => {
      const current = await client.capture.snapshot();

      if (candidatesOf(current.nodes).length > 0 || Date.now() >= deadline) {
        return current;
      }

      await delay(250);

      return await poll(deadline);
    };

    const snapshot = await poll(Date.now() + timeoutMs);

    const candidates = candidatesOf(snapshot.nodes);

    const byIndex = new Map(snapshot.nodes.map((node) => [node.index, node]));

    const isInside = (child: SnapshotNode, node: SnapshotNode): boolean => {
      let parent = child.parentIndex;

      while (parent !== undefined && parent !== node.index) {
        parent = byIndex.get(parent)?.parentIndex;
      }

      return parent === node.index;
    };

    const containsEditable = (node: SnapshotNode): boolean =>
      snapshot.nodes.filter(
        (child) =>
          (child.index === node.index || isInside(child, node)) &&
          child.editable === true &&
          child.enabled !== false
      ).length === 1;

    const fits = {
      click: (node: SnapshotNode) => node.hittable === true,
      expect: () => true,
      fill: (node: SnapshotNode) =>
        node.editable === true ||
        (containsEditable(node) &&
          !candidates.some((candidate) => candidate.editable === true)),
    } satisfies Record<typeof action, (node: SnapshotNode) => boolean>;

    const fitting = candidates.filter(fits[action]);

    const controls = fitting.filter(
      (node) =>
        action === "click" &&
        target.label !== undefined &&
        node.type !== "android.widget.TextView"
    );

    const suitable = controls.length > 0 ? controls : fitting;

    const chosen = suitable.length > 0 ? suitable : candidates;

    const editableDescendant = (node: SnapshotNode): SnapshotNode[] =>
      snapshot.nodes.filter(
        (child) => child.editable === true && isInside(child, node)
      );

    const nearestEditableBelow = (
      node: SnapshotNode
    ): SnapshotNode | undefined => {
      const below = snapshot.nodes
        .filter(
          (child) =>
            child.editable === true &&
            child.rect !== undefined &&
            node.rect !== undefined &&
            child.rect.y >= node.rect.y
        )
        .toSorted(
          (a, b) =>
            (a.rect?.y ?? 0) -
            (node.rect?.y ?? 0) -
            ((b.rect?.y ?? 0) - (node.rect?.y ?? 0))
        );

      return below[0];
    };

    const fillTarget =
      action === "fill" && chosen.length === 1 && chosen[0] !== undefined
        ? (editableDescendant(chosen[0])[0] ??
          nearestEditableBelow(chosen[0]) ??
          chosen[0])
        : undefined;

    const finalChosen = fillTarget === undefined ? chosen : [fillTarget];

    if (chosen.length !== 1 && action !== "expect") {
      throw new Error(
        `Ambiguous target ${JSON.stringify(target)}: ${JSON.stringify(chosen)}`
      );
    }

    const [node] = finalChosen;

    if (node?.ref === undefined || snapshot.refsGeneration === undefined) {
      throw new Error(
        `No exact target ${JSON.stringify(target)}: ${JSON.stringify(candidates)}`
      );
    }

    return { node, ref: formatPinnedRef(node.ref, snapshot.refsGeneration) };
  };

  const foregroundActivity = (): string => {
    const dump = adb(
      "-s",
      serial,
      "shell",
      "dumpsys",
      "activity",
      "activities"
    );

    const line =
      dump.split("\n").find((entry) => entry.includes("ResumedActivity")) ?? "";

    return line.trim().slice(0, 160);
  };

  return {
    back: async () => {
      adb("-s", serial, "shell", "input", "keyevent", "4");
      await delay(600);

      return foregroundActivity();
    },
    click: async (target) => {
      const { ref } = await resolve(target, "click");

      await client.interactions.press({ ref, settle: true });
    },
    close: async () => {
      try {
        if (opened) {
          await client.sessions.close();
        }
      } finally {
        adb("-s", serial, "reverse", "--remove", `tcp:${devicePort}`);

        adb("-s", serial, "shell", "wm", "size", "reset");

        adb("-s", serial, "shell", "wm", "density", "reset");
      }
    },
    dismiss: async () => {
      adb("-s", serial, "shell", "input", "keyevent", "4");
      await delay(400);

      return "dismissed";
    },
    errors: () =>
      Promise.resolve(
        logPath !== undefined && existsSync(logPath)
          ? readFileSync(logPath, "utf-8")
              .split("\n")
              .filter((line) => /\bE\/|\sE\s/u.test(line))
          : []
      ),
    expect: async (target, has) => {
      const { node } = await resolve(target, "expect");

      const value = [node.label, node.value, node.text]
        .filter((part) => part !== undefined)
        .join(" ");

      if (has !== undefined && !value.includes(has)) {
        throw new Error(
          `Target ${JSON.stringify(target)} has ${JSON.stringify(value)}, expected ${JSON.stringify(has)}`
        );
      }

      return has === undefined ? "visible" : `text ${JSON.stringify(value)}`;
    },
    expectCalendarColumns: async () => {
      const pollCalendar = async (
        deadline: number
      ): Promise<CaptureSnapshotResult> => {
        const current = await client.capture.snapshot();

        const weekdays = centresOf(
          current.nodes.filter((node) => weekdayNames.has(textOf(node)))
        );

        if (weekdays.length >= 7 || Date.now() >= deadline) {
          return current;
        }

        await delay(250);

        return await pollCalendar(deadline);
      };

      const snapshot = await pollCalendar(Date.now() + timeoutMs);

      const weekdays = centresOf(
        snapshot.nodes.filter((node) => weekdayNames.has(textOf(node)))
      );

      const headerBottom = Math.max(
        ...weekdays.map((weekday) => weekday.bottom)
      );

      const days = centresOf(
        snapshot.nodes.filter(
          (node) =>
            node.hittable === true &&
            (/^\d{1,2}$/u.test(textOf(node)) ||
              /^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}, \d{4}$/u.test(
                textOf(node)
              ))
        )
      ).filter((day) => day.cy > headerBottom);

      const [firstRow] = days;

      const dayRow =
        firstRow === undefined
          ? []
          : days.filter((day) => Math.abs(day.cy - firstRow.cy) <= 24);

      if (weekdays.length !== 7 || dayRow.length !== 7) {
        throw new Error(
          `Calendar columns ${weekdays.length} weekdays and ${dayRow.length} days, want 7 each`
        );
      }

      const offsetsDp = weekdays.map(
        (weekday, index) =>
          Math.abs(weekday.cx - (dayRow[index]?.cx ?? weekday.cx)) * (160 / 420)
      );

      const maxOffset = Math.max(...offsetsDp);

      if (maxOffset > 4) {
        throw new Error(
          `Calendar column offsets ${offsetsDp.map((offset) => offset.toFixed(1)).join(",")}dp, want at most 4dp`
        );
      }

      return `calendar columns max offset ${maxOffset.toFixed(1)}dp`;
    },
    expectCentered: async (target) => {
      const { node } = await resolve(target, "expect");

      const snapshot = await client.capture.snapshot();

      const byIndex = new Map(snapshot.nodes.map((n) => [n.index, n]));

      const { box, textRect } = buttonAndTextRects(
        byIndex.get(node.index) ?? node,
        snapshot.nodes
      );

      if (box === undefined || textRect === undefined) {
        throw new Error(`No hittable box for ${JSON.stringify(target)}`);
      }

      const shotPath = nodePath.join(
        tmpdir(),
        `centerprobe-${crypto.randomUUID()}.png`
      );

      await client.capture.screenshot({ path: shotPath });

      let range = { bottom: -1, top: 0 };

      try {
        const out = execFileSync(
          "magick",
          [
            shotPath,
            "-crop",
            `${box.width}x${box.height}+${box.x}+${box.y}`,
            "+repage",
            "-colorspace",
            "Gray",
            "txt:",
          ],
          { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 }
        );

        const pixels: InkPixel[] = [];

        for (const line of out.split("\n")) {
          const match = /^(?<x>\d+),(?<row>\d+): \((?<value>[\d.]+)/u.exec(
            line
          );

          if (match === null) {
            continue;
          }

          const { groups } = match;

          pixels.push({
            row: Number(groups?.row),
            value: Number(groups?.value),
            x: Number(groups?.x),
          });
        }

        range = inkRange(pixels, box, textRect);
      } finally {
        rmSync(shotPath, { force: true });
      }

      if (range.bottom < 0) {
        throw new Error(`No ink in ${JSON.stringify(target)} box`);
      }

      const offsetDp =
        Math.abs((range.top + range.bottom) / 2 - box.height / 2) * (160 / 420);

      if (offsetDp > 3) {
        throw new Error(
          `Text centre offset ${offsetDp.toFixed(1)}dp in ${JSON.stringify(target)}, want at most 3dp`
        );
      }

      return `centred offset ${offsetDp.toFixed(1)}dp`;
    },
    expectComposerDialog: () =>
      Promise.reject(new Error("expectComposerDialog step is web-only")),
    expectFullWidth: async (target) => {
      const { node } = await resolve(target, "expect");

      const snapshot = await client.capture.snapshot();

      const byIndex = new Map(snapshot.nodes.map((n) => [n.index, n]));

      const [screenWidth = 0, screenHeight = 0] = displaySize
        .split("x")
        .map((part) => Math.trunc(Number(part)));

      let current: SnapshotNode | undefined = byIndex.get(node.index) ?? node;

      let sheet: SnapshotNode | undefined;

      while (current !== undefined && sheet === undefined) {
        const { rect } = current;

        if (
          rect !== undefined &&
          rect.y > 0 &&
          rect.y + rect.height >= screenHeight - 1
        ) {
          sheet = current;
        }

        current =
          current.parentIndex === undefined
            ? undefined
            : byIndex.get(current.parentIndex);
      }

      const rect = sheet?.rect;

      if (
        rect === undefined ||
        rect.x > 1 ||
        rect.x + rect.width < screenWidth - 1
      ) {
        throw new Error(
          `Sheet bounds ${rect === undefined ? "none" : `[${rect.x},${rect.x + rect.width}]`}, want [0,${screenWidth}]`
        );
      }

      return `sheet [0,${screenWidth}]`;
    },
    expectThumbInside: async (target) => {
      const name = target.label ?? target.text ?? "";

      const pollSwitch = async (
        deadline: number,
        polls: number
      ): Promise<CaptureSnapshotResult> => {
        const current = await client.capture.snapshot();

        const found = current.nodes.some(
          (candidate) =>
            candidate.type === "android.widget.Switch" &&
            (candidate.label ?? "").includes(name)
        );

        if (found || Date.now() >= deadline) {
          return current;
        }

        if (polls % 8 === 7) {
          adb(
            "-s",
            serial,
            "shell",
            "input",
            "swipe",
            "540",
            "1800",
            "540",
            "700",
            "300"
          );
        }

        await delay(250);

        return await pollSwitch(deadline, polls + 1);
      };

      const snapshot = await pollSwitch(Date.now() + 30_000, 0);

      const node = snapshot.nodes.find(
        (candidate) =>
          candidate.type === "android.widget.Switch" &&
          (candidate.label ?? "").includes(name)
      );

      if (node === undefined) {
        throw new Error(`No switch ${JSON.stringify(target)}`);
      }

      const byIndex = new Map(snapshot.nodes.map((n) => [n.index, n]));

      const descendants = snapshot.nodes.filter((candidate) => {
        let parent = candidate.parentIndex;

        while (parent !== undefined && parent !== node.index) {
          parent = byIndex.get(parent)?.parentIndex;
        }

        return parent === node.index && candidate.rect !== undefined;
      });

      const [thumb] = descendants
        .filter(
          (candidate) =>
            candidate.rect !== undefined &&
            candidate.rect.width < (node.rect?.width ?? 0)
        )
        .toSorted(
          (a, b) =>
            (a.rect?.width ?? 0) * (a.rect?.height ?? 0) -
            (b.rect?.width ?? 0) * (b.rect?.height ?? 0)
        );

      const marginDp =
        ((node.rect?.x ?? 0) +
          (node.rect?.width ?? 0) -
          ((thumb?.rect?.x ?? 0) + (thumb?.rect?.width ?? 0))) *
        (160 / 420);

      if (thumb === undefined || marginDp < 1) {
        throw new Error(
          `Switch thumb margin ${marginDp.toFixed(1)}dp in ${JSON.stringify(target)}, want at least 1dp inside the track`
        );
      }

      adb(
        "-s",
        serial,
        "shell",
        "for i in 1 2 3 4; do input swipe 540 700 540 1800 300; sleep 0.2; done"
      );

      return `thumb inside by ${marginDp.toFixed(1)}dp`;
    },
    expectGone: async (target) => {
      await client.command.wait({ absent: selector(target), timeoutMs });
    },
    fill: async (target, text) => {
      const { ref } = await resolve(target, "fill");

      await client.interactions.press({ ref, settle: true });
      adb("-s", serial, "shell", "input", "keycombination", "113", "29");
      await delay(250);
      await client.interactions.type({ text });
    },
    mailCode: async (code) => {
      const { ref } = await resolve({ label: "Digit 1 of 6" }, "fill");

      await client.interactions.press({ ref, settle: true });
      await delay(250);
      await client.interactions.type({ text: code });

      return "code typed into the code slots";
    },
    foreground: () => {
      const line = foregroundActivity();

      if (!line.includes(app)) {
        throw new Error(`App not in foreground: ${line}`);
      }

      return Promise.resolve(line);
    },
    goto: async (path) => {
      if (path !== "/") {
        throw new Error(`Android does not support path ${path}`);
      }

      await open();
    },
    reload: open,
    shot: async (path) => {
      await client.capture.screenshot({ path });
    },
    url: () => Promise.reject(new Error("url step is web-only")),
  };
};
