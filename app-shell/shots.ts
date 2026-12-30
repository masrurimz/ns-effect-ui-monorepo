import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const list: [string, number, number, string, string][] = [];
for (const [n, h, s] of [["tasks","tasks",""],["charts","charts",""],["members","members",""],["account","account",""],["new","new",""],["ws","tasks","open=ws"],["me","tasks","open=me"],["loading","loading",""],["signin","sign-in","in=0"],["want","members","in=0"],["code","code","in=0&code=482"],["password","password","in=0"],["name","name","in=0"],["invite","invite","in=0"]])
  for (const [w, hh] of [[1440, 900], [390, 844], [820, 1180], [320, 640], [1024, 700]] as const) for (const t of ["light", "dark"]) if (!(n === "me" && w < 1024) && (w === 1440 || w === 390 || t === "light")) list.push([`${n}-${w}-${t}`, w, hh, h, `${s}&theme=${t}`]);
let bad = 0;
for (const [n, w, h, hash, qs] of list) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5 });
  const errs: string[] = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`file://${d}/index.html?${qs}#/${hash}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(60);
  const m = await p.evaluate(() => {
    const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const out: string[] = []; const min = innerWidth < 1024 ? 44 : 24;
    if (document.documentElement.scrollWidth > innerWidth) out.push("overflow " + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll<HTMLElement>("button,input")) { if (!e.checkVisibility() || e.closest(".otp") || e.matches(".ck,.sw,.lnk,.scrim")) continue; const r = e.getBoundingClientRect(); if (r.height < min - .5) out.push(`small ${e.textContent!.slice(0, 20)} ${r.height}`); if (r.right > innerWidth + 1) out.push("off " + e.textContent!.slice(0, 20)); }
    const covered = document.querySelector(".scrim") !== null;
    for (const e of document.querySelectorAll<HTMLElement>("h1,h2,p,b,small,button,label,span")) {
      if (!e.checkVisibility() || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      let q: HTMLElement | null = e, bg = [0, 0, 0, 0]; while (q) { const c = rgb(getComputedStyle(q).backgroundColor); if (c.length === 3 || c[3] === 1) { bg = c; break; } q = q.parentElement; }
      const a = lum(rgb(getComputedStyle(e).color).slice(0, 3)), z = lum(bg.slice(0, 3)), k = (Math.max(a, z) + .05) / (Math.min(a, z) + .05);
      if (k < 4.5 && !covered) out.push(`contrast ${k.toFixed(2)} ${e.textContent!.trim().slice(0, 24)}`);
    }
    return [...new Set(out)];
  });
  if (m.length || errs.length) { bad++; console.log(n, m.slice(0, 5), errs); }
  await p.screenshot({ path: `${d}/out/${n}.png` }); await p.close();
}
console.log(`${list.length} screens, ${bad} with findings`);
// walk
const p = await b.newPage({ viewport: { width: 390, height: 844 } }); const say = async (l: string, ok: Promise<boolean> | boolean) => console.log((await ok) ? "ok  " : "FAIL", l);
await p.goto(`file://${d}/index.html?in=0#/members`);
await say("signed out on Members shows why", p.getByText("Sign in to open Members.").isVisible());
await p.getByLabel("Email").fill("nope"); await p.getByRole("button", { name: "Continue" }).click(); await say("bad email explains itself", p.getByRole("alert").isVisible());
await p.getByLabel("Email").fill("dewi@studioruang.id"); await p.getByRole("button", { name: "Continue" }).click();
await p.getByLabel("6-digit code").fill("000000"); await say("wrong code explains itself", p.getByText("wrong or has expired").isVisible());
await p.getByLabel("6-digit code").fill("482913"); await say("lands on Members, where they were going", p.getByRole("heading", { name: "Members" }).isVisible());
await p.getByRole("button", { name: /Switch workspace/ }).click(); await p.getByRole("button", { name: /Rumah Lestari/ }).click(); await say("workspace switched", p.getByRole("button", { name: /Workspace: Rumah Lestari/ }).isVisible());
await p.getByRole("navigation").getByRole("button", { name: "Tasks" }).click(); await p.goBack(); await say("back button works", p.getByRole("heading", { name: "Members" }).isVisible());
await p.goForward(); await p.getByRole("button", { name: "New task" }).click(); await p.getByLabel("Title").waitFor(); await say("no tabs on the form page", (await p.locator(".pill").count()) === 0);
await p.getByLabel("Title").fill("Buy paint"); await p.getByRole("button", { name: "Create" }).click(); await p.getByRole("heading", { name: "Tasks" }).waitFor(); await say("task added", p.getByText("Buy paint").isVisible());
await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(200); await say("wide window swaps pill for sidebar", p.locator(".side").isVisible());
await p.keyboard.press("Tab"); await say("skip link first", (await p.evaluate(() => document.activeElement?.className)) === "skip");
await b.close();
