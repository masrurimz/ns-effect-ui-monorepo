import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
type Case = [string, number, number, string, string]; const list: Case[] = [];
const screens: [string, string, string][] = [["home","home",""],["tasks","tasks/today",""],["all","tasks/all",""],["charts","charts/bars",""],["lines","charts/lines",""],["shares","charts/shares",""],["people","members/people",""],["invites","members/invites",""],["profile","account/profile",""],["spaces","account/workspaces",""],["settings","account/settings",""],["new","new",""],["ws","home","open=ws"],["secs","tasks/today","open=secs"],["find","tasks/today","open=find"],["me","home","open=me"],["isle","tasks/today","bar=island"],["isleflip","tasks/today","bar=island&flip"],["loading","loading",""],["signin","sign-in","in=0"],["want","members","in=0"],["bademail","sign-in","in=0&err=Enter an email address, like you@example.com."],["code","code","in=0&code=482&email=dewi@studioruang.id"],["password","password","in=0"],["name","name","in=0&email=sari@example.com"],["invite","invite","in=0"]];
for (const [n, h, s] of screens) for (const [w, hh] of [[1440, 900], [390, 844], [820, 1180], [320, 640], [1024, 700]] as const) for (const t of ["light", "dark"]) {
  if ((n === "me" && w < 600) || (["secs", "isle", "isleflip"].includes(n) && w >= 600)) continue;
  if (w === 1440 || w === 390 || t === "light") list.push([`${n}-${w}-${t}`, w, hh, h, `${s}&theme=${t}`]);
}
for (let c = 0; c < 8; c++) for (const t of ["light", "dark"]) for (const [n, h] of [["home", "home"], ["settings", "account/settings"], ["tasks", "tasks/today"]]) for (const w of [1440, 390]) list.push([`c${c}-${n}-${w}-${t}`, w, w === 390 ? 844 : 900, h, `colour=${c}&theme=${t}`]);
const sizes: [string, number, number, string][] = [["open", 1440, 900, ""], ["closed", 1440, 900, "side=closed"], ["tab-land", 1180, 820, ""], ["tab-port", 820, 1180, ""], ["tab-over", 820, 1180, "over"], ["small-tab", 600, 960, ""], ["phone-land", 844, 390, ""], ["phone-land-s", 667, 375, ""], ["land-over", 844, 390, "over"], ["phone", 390, 844, ""]];
for (const os of ["apple", "android", "windows", "linux"]) for (const [z, w, hh, x] of sizes) for (const [n, h] of [["home", "home"], ["tasks", "tasks/today"], ["members", "members/people"], ["settings", "account/settings"], ["charts", "charts/bars"], ["code", "code"]]) for (const t of ["light", "dark"]) { if (t === "dark" && !["open", "phone", "tab-port"].includes(z)) continue; if (n === "code" && x) continue; list.push([`os-${os}-${z}-${n}-${t}`, w, hh, h, `os=${os}&theme=${t}&${x}${n === "code" ? "&in=0&code=482&email=dewi@example.com" : ""}`]); }
let bad = 0, low = 99, texts = 0;
const run = async ([n, w, h, hash, qs]: Case) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5 }); const errs: string[] = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(`file://${d}/index.html?shot&${qs}#/${hash}`); await p.evaluate(() => document.fonts.ready); await p.addStyleTag({ content: "*{animation:none!important;transition:none!important}" }); await p.waitForTimeout(80);
  const m = await p.evaluate(() => { const sb = document.querySelector<HTMLElement>(".side"); const extra: string[] = []; if (sb && document.documentElement.dataset.nav === "over") { const c = document.createElement("canvas").getContext("2d")!; c.fillStyle = getComputedStyle(sb).backgroundColor; c.fillRect(0, 0, 1, 1); if (c.getImageData(0, 0, 1, 1).data[3] < 250) extra.push("floating sidebar is see-through"); } if (sb && document.documentElement.dataset.nav !== "over" && sb.offsetWidth && sb.scrollHeight > sb.clientHeight + 1) extra.push("sidebar scrolls " + sb.scrollHeight + ">" + sb.clientHeight);
    const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!; const memo = new Map<string, number[]>();
    const rgba = (s: string) => { if (!memo.has(s)) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = s; cx.fillRect(0, 0, 1, 1); const x = cx.getImageData(0, 0, 1, 1).data; memo.set(s, [x[0], x[1], x[2], x[3] / 255]); } return memo.get(s)!; };
    const lum = (c: number[]) => { const [r, g, z] = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * z; };
    const over = (f: number[], k: number[]) => [0, 1, 2].map((j) => f[j] * f[3] + k[j] * (1 - f[3]));
    const out: string[] = []; const min = innerWidth < 1024 ? 44 : 24; let low = 99, texts = 0; const cover = document.querySelector(".scrim:not(.clear)");
    if (document.documentElement.scrollWidth > innerWidth) out.push("overflow " + document.documentElement.scrollWidth);
    for (const e of document.querySelectorAll<HTMLElement>("button,input")) { if (!e.checkVisibility() || e.closest(".otp") || e.matches(".ck,.sw,.lnk")) continue; const r = e.getBoundingClientRect(); if (r.height < min - .5) out.push(`small ${(e.textContent || e.id).slice(0, 20)} ${r.height}`); if (r.right > innerWidth + 1 || r.left < -1) out.push("off " + e.textContent!.slice(0, 20)); }
    for (const e of document.querySelectorAll<HTMLElement>(".tl,.nm span,.it .trunc")) if (e.checkVisibility() && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 1) out.push("cut " + e.textContent);
    for (const e of document.querySelectorAll<HTMLElement>(".tab")) { const t = e.querySelector(".tl")!.getBoundingClientRect(), r = e.getBoundingClientRect(); if (e.checkVisibility() && t.width > r.width) out.push("label wider than tab " + e.textContent); }
    for (const e of document.querySelectorAll<HTMLElement>("h1,h2,p,b,small,button,label,span,kbd,i")) {
      if (!e.checkVisibility() || e.closest(".sr") || (cover && !e.closest(".sheet,.pal,.dlg")) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
      const stack: number[][] = []; let q: HTMLElement | null = e, op = 1, glass = false;
      while (q) { const cs = getComputedStyle(q); op *= +cs.opacity; if (q.classList.contains("glass")) glass = true; let c = rgba(cs.backgroundColor); if (q.classList.contains("sh")) c = rgba(getComputedStyle(q.querySelector("path")!).fill); if (q.classList.contains("tab") && q.hasAttribute("aria-current")) c = rgba(getComputedStyle(document.querySelector(".blob")!).backgroundColor); if (c[3]) stack.push(c); if (c[3] === 1) break; q = q.parentElement; }
      const roots = glass ? [rgba(getComputedStyle(document.querySelector(".page")!).backgroundColor), rgba(getComputedStyle(document.body).color)] : [[255, 255, 255, 1]];
      for (const root of roots) { let bg = root.slice(0, 3); for (const c of stack.reverse()) bg = over(c, bg); stack.reverse(); const f = rgba(getComputedStyle(e).color), fg = over([f[0], f[1], f[2], f[3] * op], bg); const a = lum(fg), z = lum(bg), k = (Math.max(a, z) + .05) / (Math.min(a, z) + .05); texts++; low = Math.min(low, k); if (k < 4.5) out.push(`contrast ${k.toFixed(2)} ${e.textContent!.trim().slice(0, 24)}`); }
    }
    return { out: [...new Set([...extra, ...out])], low, texts };
  });
  low = Math.min(low, m.low); texts += m.texts;
  if (m.out.length || errs.length) { bad++; console.log(n, m.out.slice(0, 6).join(" | "), errs.join(" ")); }
  await p.screenshot({ path: `${d}/out/${n}.png` }); await p.close();
};
for (let k = 0; k < list.length; k += 8) await Promise.all(list.slice(k, k + 8).map(run));
console.log(`${list.length} screens, ${bad} with findings, lowest contrast ${low.toFixed(2)} over ${texts} checks`);

const p = await b.newPage({ viewport: { width: 390, height: 844 } }); p.setDefaultTimeout(4000); const errs: string[] = []; p.on("pageerror", (e) => errs.push(String(e)));
const say = async (l: string, f: () => Promise<unknown>) => { try { const r = await f(); console.log(r === false ? "FAIL" : "ok  ", l); } catch (e) { console.log("FAIL", l, String(e).split("\n")[0]); } };
const h1 = (n: string) => p.getByRole("heading", { level: 1, name: n, exact: true }).waitFor(); const u = `file://${d}/index.html`; const bar = p.locator(".pill");
await p.goto(`${u}?in=0&theme=light#/members`);
await say("signed out on Members says why", () => p.getByText("Sign in to open Members.").waitFor());
await say("bad email explains itself", async () => { await p.getByLabel("Email").fill("nope"); await p.getByRole("button", { name: "Continue" }).click(); await p.getByRole("alert").waitFor(); });
await say("email leads to code", async () => { await p.getByLabel("Email").fill("dewi@studioruang.id"); await p.getByRole("button", { name: "Continue" }).click(); await h1("Check your email"); });
await say("wrong code explains itself", async () => { await p.waitForTimeout(500); await p.getByLabel("6-digit code").fill("000000"); await p.getByText("wrong or has expired").waitFor(); });
await say("each digit fills one petal", async () => { await p.getByLabel("6-digit code").pressSequentially("482"); return (await p.locator(".bloom .full").count()) === 3; });
await say("right code lands on Members", async () => { await p.getByLabel("6-digit code").pressSequentially("913"); await h1("People"); await p.waitForTimeout(600); });
await say("bar shows Members views", async () => (await bar.locator("> .tab").allTextContents()).join().startsWith("People,Invites"));
await say("up goes Home, bar shows five sections", async () => { await p.getByRole("button", { name: "Home", exact: true }).click(); await h1("Good morning, Dewi"); return (await bar.locator("> .tab").count()) === 5; });
await say("section tab opens its views", async () => { await bar.getByRole("button", { name: "Tasks" }).click(); await h1("Today"); return (await bar.locator("> .tab").count()) === 4; });
await say("quick taps during the morph land", async () => { await p.getByRole("button", { name: "Home", exact: true }).click(); await bar.getByRole("button", { name: "Charts" }).click({ force: true }); await bar.getByRole("button", { name: "Shares" }).click({ force: true }); await h1("Shares"); });
await say("section menu switches in two taps", async () => { await p.getByRole("button", { name: /Switch section/ }).click(); await p.getByRole("menuitem", { name: "Tasks" }).click(); await h1("Today"); });
await say("Back and reload keep the view", async () => { await bar.getByRole("button", { name: "All" }).click(); await h1("All tasks"); await p.goBack(); await h1("Today"); await p.goForward(); await h1("All tasks"); return p.url().endsWith("tasks/all"); });
await say("done, then Undo", async () => { await p.getByRole("checkbox", { name: "Call the plumber" }).click(); await p.getByRole("button", { name: "Undo" }).click(); return (await p.getByRole("checkbox", { name: "Call the plumber" }).getAttribute("aria-checked")) === "false"; });
await say("no bar on the form", async () => { await p.getByRole("button", { name: "New task" }).click(); await p.getByLabel("Title").fill("Buy paint"); const n = await bar.count(); await p.getByRole("button", { name: "Create" }).click(); await p.getByText("Buy paint").waitFor(); return n === 0; });
await say("workspace switch changes colour and name", async () => { const c = () => p.evaluate(() => document.documentElement.style.cssText); await p.getByRole("button", { name: "Home", exact: true }).click(); const a = await c(); await p.getByRole("button", { name: /Switch workspace/ }).click(); await p.getByRole("button", { name: /Rumah Lestari/ }).click(); await p.getByRole("button", { name: /Workspace: Rumah Lestari/ }).waitFor(); return a !== (await c()); });
await p.setViewportSize({ width: 1440, height: 900 }); await p.waitForTimeout(500);
await say("wide window shows the sidebar", () => p.locator(".side").waitFor());
await say("keyboard search opens a page", async () => { await p.keyboard.press("Control+k"); await p.keyboard.type("invites"); await p.keyboard.press("Enter"); await h1("Invites"); });
await say("Escape closes search and returns focus", async () => { await p.getByRole("button", { name: /Search or jump/ }).click(); await p.getByRole("combobox").waitFor(); await p.keyboard.press("Escape"); return p.evaluate(() => document.activeElement?.classList.contains("find") ?? false); });
await say("sidebar closes and views move into the page", async () => { await p.getByRole("button", { name: "Close sidebar" }).click(); await p.getByRole("navigation", { name: "Members views" }).getByRole("button", { name: /People/ }).click(); await h1("People"); return (await p.locator(".side .branch").count()) === 0; });
await say("closed sidebar survives a reload", async () => { await p.goto(`${u}?theme=light#/members/people`); await p.reload(); await p.getByRole("button", { name: "Open sidebar" }).waitFor(); });
await say("Ctrl B opens it again", async () => { await p.keyboard.press("Control+b"); await p.getByRole("button", { name: "Close sidebar" }).waitFor(); });
await p.setViewportSize({ width: 820, height: 1180 }); await p.waitForTimeout(400);
await say("tablet starts with icons", () => p.getByRole("button", { name: "Open sidebar" }).waitFor());
await say("tablet sidebar floats, Escape closes it", async () => { await p.getByRole("button", { name: "Open sidebar" }).click(); await p.locator(".scrim.over").waitFor(); await p.keyboard.press("Escape"); await p.getByRole("button", { name: "Open sidebar" }).waitFor(); return p.evaluate(() => document.activeElement?.classList.contains("tgl") ?? false); });
await say("tablet sidebar closes after a choice", async () => { await p.getByRole("button", { name: "Open sidebar" }).click(); await p.locator(".side").getByRole("button", { name: "Charts" }).click(); await h1("Bars"); await p.getByRole("button", { name: "Open sidebar" }).waitFor(); });
await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
await say("turning the phone keeps the page", async () => { await p.locator(".pill").waitFor(); await p.setViewportSize({ width: 844, height: 390 }); await p.getByRole("button", { name: "Open sidebar" }).waitFor(); await h1("Bars"); return (await p.locator(".pill").isVisible()) === false; });
await p.goto(`${u}?bar=island&theme=light#/tasks/today`); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
await say("island opens sections in place", async () => { await p.getByRole("button", { name: /Show all sections/ }).click(); await bar.getByRole("button", { name: "Members" }).click(); await h1("People"); });
const rm = await b.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }); await rm.goto(`${u}#/home`); await rm.locator(".pill .tab").nth(1).click(); await rm.waitForTimeout(30);
console.log((await rm.evaluate(() => document.getAnimations().length)) === 0 ? "ok  " : "FAIL", "reduced motion runs no animation"); console.log("page errors", errs);
for (const v of ["row", "island"]) { const m = await b.newPage({ viewport: { width: 390, height: 844 } }); await m.goto(`${u}?shot&bar=${v}#/tasks/today`); await m.waitForTimeout(200); console.log("bar", v, "covers", await m.evaluate(() => Math.round(innerHeight - document.querySelector(".pill")!.getBoundingClientRect().top)), "px"); await m.close(); }
// film strip of the morph
const f = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await f.goto(`${u}?theme=light#/home`); await f.addStyleTag({ content: ".lab{display:none}" }); await f.waitForTimeout(500); const clip = { x: 0, y: 700, width: 390, height: 144 }; await f.screenshot({ path: `${d}/out/strip-0.png`, clip });
await f.locator(".pill .tab").nth(1).click(); await f.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
for (const [k, t] of [[1, 60], [2, 130], [3, 440]]) { await f.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t; }), t); await f.screenshot({ path: `${d}/out/strip-${k}.png`, clip }); }
await b.close();
