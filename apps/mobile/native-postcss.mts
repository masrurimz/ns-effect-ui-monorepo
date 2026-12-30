import { MasonPostcss } from "@effect/ui-nativescript/node";
import type { AcceptedPlugin, Plugin, Root } from "postcss";
import valueParser from "postcss-value-parser";

const springlessCurve = "cubic-bezier(0.2, 0.8, 0.2, 1)";

export const dropStartingStyle: Plugin = {
  Once(root) {
    root.walkAtRules("starting-style", (atRule) => {
      atRule.remove();
    });
  },
  postcssPlugin: "ns-drop-starting-style",
};

export const fractionPercentOpacity: Plugin = {
  Once(root) {
    root.walkDecls("opacity", (decl) => {
      const match = /^(?<value>[+-]?(?:\d+(?:\.\d+)?|\.\d+))%$/u.exec(
        decl.value.trim()
      );

      if (match?.groups !== undefined) {
        decl.value = String(Number(match.groups.value ?? "0") / 100);
      }
    });
  },
  postcssPlugin: "ns-fraction-percent-opacity",
};

const readsThemeTokens = (root: Root): ReadonlyMap<string, string> => {
  const tokens = new Map<string, string>();

  root.walkDecls(/^--(?:animate|ease|motion)-/u, (decl) => {
    if (!tokens.has(decl.prop)) {
      tokens.set(decl.prop, decl.value);
    }
  });

  return tokens;
};

const nativeTiming = (
  value: string,
  tokens: ReadonlyMap<string, string>
): string => {
  const parsed = valueParser(value);

  parsed.walk((node) => {
    if (node.type !== "function") {
      return;
    }

    const token =
      node.value === "var" ? tokens.get(node.nodes[0]?.value ?? "") : undefined;

    if (token !== undefined) {
      Object.assign(node, { type: "word", value: nativeTiming(token, tokens) });
    } else if (node.value === "linear") {
      Object.assign(node, { type: "word", value: springlessCurve });
    }
  });

  return valueParser.stringify(parsed.nodes);
};

export const nativeAnimations: Plugin = {
  Once(root) {
    root.walkRules(/::view-transition/u, (rule) => {
      rule.remove();
    });

    root.walkDecls("animation-timeline", ({ parent }) => {
      parent?.each((node) => {
        if (node.type === "decl" && node.prop.startsWith("animation")) {
          node.remove();
        }
      });
    });

    const tokens = readsThemeTokens(root);

    root.walkDecls(/^animation/u, (decl) => {
      decl.value = nativeTiming(decl.value, tokens);
    });

    root.walkAtRules("keyframes", (keyframes) => {
      keyframes.walkDecls("filter", (decl) => {
        decl.remove();
      });
    });
  },
  postcssPlugin: "ns-native-animations",
};

export const hundredFontWeights: Plugin = {
  Once(root) {
    root.walkDecls(/font-weight$/u, (decl) => {
      decl.value = decl.value.replaceAll(/\b\d{3}\b/gu, (weight) =>
        String(Math.round(Number(weight) / 100) * 100)
      );
    });
  },
  postcssPlugin: "ns-hundred-font-weights",
};

export const nativeCssPlugins = (projectRoot: string): AcceptedPlugin[] => [
  ...MasonPostcss.plugins({ projectRoot }),
  dropStartingStyle,
  fractionPercentOpacity,
  nativeAnimations,
  hundredFontWeights,
];
