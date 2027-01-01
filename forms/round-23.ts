// Round 23: page headers, drawn on the real app. Run against a web dev server:
// bun forms/round-23.ts <repo> <base url> <out dir>
import { mkdirSync } from "node:fs";
const [repo, base, out] = process.argv.slice(2) as [string, string, string];
mkdirSync(out, { recursive: true });
const { chromium } = await import(`${repo}/packages/verify/node_modules/playwright-core`);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const paths: Record<string, string> = { board: "/projects/lestari/plan/board", inv: "/projects/lestari/money/invoices", over: "/projects/lestari/overview", team: "/projects/lestari/team", today: "/tasks/today" };
const ring = (pct: number, size = 64) => `<svg width="${size}" height="${size}" viewBox="0 0 64 64" style="flex:none;transform:rotate(-90deg)"><circle cx="32" cy="32" r="27" fill="none" stroke="var(--brand)" stroke-opacity=".16" stroke-width="8"/><circle cx="32" cy="32" r="27" fill="none" stroke="var(--brand)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(pct / 100) * 169.6} 169.6"/></svg>`;
const bar = (pct: number) => `<div style="height:8px;border-radius:9px;background:color-mix(in oklab,var(--brand) 16%,transparent);margin-top:14px"><div style="height:8px;border-radius:9px;width:${pct}%;background:var(--brand)"></div></div>`;
const em = (t: string) => `<span style="color:var(--brand)">${t}</span>`;
const say = (title: string, line: string, extra = "", wide = false) => `<div style="display:flex;align-items:center;gap:16px;padding:${wide ? "6px 0 2px" : "44px 0 6px"}"><div style="flex:1;min-width:0"><h1 style="margin:0;font-size:${wide ? 32 : 30}px;line-height:${wide ? 38 : 35}px;font-weight:700;letter-spacing:-.03em;text-wrap:balance">${title}</h1><p style="margin:6px 0 0;font-size:15px;line-height:21px;color:var(--muted-foreground)">${line}</p></div>${extra}</div>`;
const panel = (big: string, label: string, line: string, extra: string, wide = false) => `<div style="background:var(--brand-soft);color:var(--brand-soft-foreground);${wide ? "border-radius:28px;padding:24px 28px" : "margin:-14px -16px 0;border-radius:0 0 32px 32px;padding:36px 20px 22px"}"><div style="display:flex;align-items:center;gap:16px"><div style="flex:1"><p style="margin:0;font-size:14px;font-weight:600">${label}</p><h1 style="margin:2px 0 0;font-size:38px;line-height:44px;font-weight:700;letter-spacing:-.035em">${big}</h1><p style="margin:2px 0 0;font-size:14px">${line}</p></div>${extra.startsWith("<svg") ? extra : ""}</div>${extra.startsWith("<svg") ? "" : extra}</div>`;
const over = "1 task is late";
const heads = (wide: boolean): Record<string, Record<string, string>> => ({
  a: { board: say(`3 to do, ${em("1 is late")}`, "Nothing is in progress", "", wide), inv: say(`${em("3 invoices")} wait for you`, "IDR 25.900.000 in total", "", wide), none: say("You're all caught up", "No invoices wait for you", "", wide), over: say(`Halfway there, ${em(over)}`, "Next: Send the building permit", ring(50), wide), today: say(`2 to do today, ${em("1 is late")}`, "Friday, 1 January", "", wide) },
  b: { board: "", inv: panel("25.900.000", "Waiting for you, IDR", "3 invoices, 43.800.000 left in the budget", bar(12), wide), none: "", over: panel("50%", "Rumah Lestari", "2 of 4 tasks done, 1 is late", ring(50, 84), wide), today: panel("2 to do", "Friday, 1 January", "1 is late", ring(0, 84), wide) },
  c: { board: "", inv: "", none: "", over: "", today: "" },
});
const shot = async (v: string, page: string, w: number, name: string, o: { dark?: boolean; empty?: boolean; scroll?: number } = {}) => {
  const p = await b.newPage({ deviceScaleFactor: w < 500 ? 2 : 1.5, viewport: { height: w < 500 ? 844 : 620, width: w } });
  await p.goto(`${base}/kit.html?${new URLSearchParams({ frame: "app", path: paths[page]!, scene: "full", signedIn: "true" })}`);
  await p.locator("#main-content").first().waitFor(); await p.waitForTimeout(900);
  if (o.dark) await p.evaluate(() => document.documentElement.classList.add("dark"));
  if (v !== "now") await p.evaluate(([html, v, page, wide, empty]: [string, string, string, boolean, boolean]) => {
    const main = document.querySelector("#main-content") as HTMLElement; const old = main.firstElementChild as HTMLElement;
    const text = (t: string) => [...main.querySelectorAll<HTMLElement>("*")].find((e) => e.children.length === 0 && e.textContent?.trim() === t);
    const action = old.children[1] as HTMLElement | undefined;
    const holder = document.createElement("div"); holder.innerHTML = html;
    if (html !== "") { if (wide && action && holder.firstElementChild) (holder.firstElementChild as HTMLElement).append(action); old.replaceWith(holder); } else if (action && !wide) { old.firstElementChild!.remove(); old.style.minHeight = "0"; old.style.justifyContent = "flex-end"; } else if (v === "c") old.firstElementChild!.remove();
    if (v === "c" && !action) old.style.display = "none";
    if (v !== "c" && page === "over") { let e = text("50% done") as HTMLElement; while (e.parentElement !== main) e = e.parentElement!; e.style.display = "none"; }
    if (v !== "c" && page === "inv") { const n = [...main.querySelectorAll<HTMLElement>("*")].find((e) => e.children.length === 0 && e.textContent === "3"); if (n) n.style.display = "none"; }
    if (empty) { let e = text("Waiting for you") as HTMLElement; while (e.parentElement && !e.parentElement.textContent?.includes("Decided")) e = e.parentElement; e.style.display = "none"; }
  }, [heads(w > 500)[v]![o.empty ? "none" : page] ?? "", v, page, w > 500, o.empty ?? false]);
  if (o.scroll) await p.evaluate((y: number) => { for (const e of document.querySelectorAll("*")) if (e.scrollHeight > e.clientHeight + 200 && getComputedStyle(e).overflowY !== "visible" && e.clientHeight > 400) e.scrollTop = y; }, o.scroll);
  await p.waitForTimeout(300); await p.screenshot({ path: `${out}/${name}.png` }); await p.close();
};
for (const v of ["now", "a", "b", "c"]) for (const page of ["inv", "over", "today"]) await shot(v, page, 390, `${v}-${page}`);
await shot("a", "inv", 390, "s-empty", { empty: true }); await shot("a", "inv", 390, "s-scroll", { scroll: 420 }); await shot("a", "over", 390, "s-dark", { dark: true }); await shot("c", "team", 390, "s-team");
await shot("a", "inv", 1280, "d-inv"); await shot("a", "over", 1280, "d-over"); await shot("a", "board", 1280, "d-board");
await b.close(); console.log("done");
