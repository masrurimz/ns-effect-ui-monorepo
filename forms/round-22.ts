// Round 22: the kit gallery inside the app's REAL shell. Run against an app whose menu tree is the kit:
// bun forms/round-22.ts <repo> <app url> . Page bodies come from round-21.html.
import { mkdirSync, readFileSync } from "node:fs";
const [repo, base] = process.argv.slice(2) as [string, string];
const dir = import.meta.dir; const out = "/tmp/kitshots"; mkdirSync(out, { recursive: true });
const { chromium } = await import(`${repo}/packages/verify/node_modules/playwright-core`);
const html = readFileSync(`${dir}/round-21.html`, "utf8");
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const email = `kit${Date.now()}@example.com`; let made = false;
const open = async (w: number, h: number, dark = false) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? "dark" : "light", hasTouch: w < 500, isMobile: w < 500, deviceScaleFactor: w < 500 ? 2 : 1 });
  const p = await c.newPage(); p.setDefaultTimeout(9000);
  await p.goto(base); await p.getByText("Use a password", { exact: true }).click();
  if (!made) { await p.getByText("Create an account", { exact: true }).click(); await p.getByLabel("Name").fill("Zahid"); }
  await p.getByLabel("Email").fill(email); await p.getByLabel("Password", { exact: true }).fill("verify-password-123");
  await (made ? p.getByLabel("Sign in", { exact: true }) : p.getByText("Create account", { exact: true })).click();
  made = true; await p.locator("#main-content").waitFor(); await p.waitForTimeout(1200);
  return p;
};
const body = async (p: any, fig: number, phone: boolean, dark = false) => p.evaluate(([html, fig, phone, dark]: [string, number, boolean, boolean]) => {
  const d = new DOMParser().parseFromString(html, "text/html");
  const src = d.querySelectorAll(phone ? "#b78-level-phone .win" : "#b77-level-pages .win")[fig]!;
  src.querySelectorAll(".toc,.lv,.pt").forEach((e) => e.remove());
  if (phone && !src.querySelector("h1")) { const t = ["UI kit", "Approve an invoice"][fig]!; (src.querySelector(".chips") ?? src.querySelector(".mp"))!.insertAdjacentHTML("beforebegin", `<div class="hd" style="padding:0 0 12px;margin:0"><h1>${t}</h1></div>`); }
  const host = document.createElement("div"); const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `<style>${d.querySelector("style")!.textContent}
:host{display:block;font:400 14px/20px "Inter Variable",Inter}b,small,span,p,h1,h2,h3,h4,h5,th,td{font-family:inherit}.mp,.chips{padding-left:0!important;padding-right:0!important}.win{position:relative}.hd.row{padding-right:112px}.st4 .ph{width:100%!important;max-width:232px;margin-left:0;margin-right:0}.st4>div{min-width:0}.look{position:absolute;right:0;top:4px;display:inline-flex;align-items:center;gap:7px;height:38px;padding:0 15px;border-radius:16px;corner-shape:squircle;background:var(--card);font-weight:600}.look i{width:14px;height:14px;border-radius:9px;background:var(--b)}.win{width:auto!important;height:auto!important;min-height:${phone ? "1200px" : "0"};border-radius:0!important;box-shadow:none!important;background:transparent!important;display:block!important;overflow:visible}.two{grid-template-columns:1fr!important}.pg{padding:0;overflow:visible}</style><div class="win ${phone ? "mob" : ""} ${dark ? "dark" : ""}">${phone ? src.innerHTML : src.querySelector(".pg")!.outerHTML.replace('<div class="pg','<span class="look"><i></i>Look</span><div class="pg')}</div>`;
  const main = document.querySelector("#main-content") as HTMLElement;
  for (const e of [...main.children] as HTMLElement[]) e.style.display = "none";
  for (const e of document.querySelectorAll<HTMLElement>('button,a')) if (/Confirm your email|^Z$/.test(e.innerText.trim()) || /Zahid|account/i.test(e.getAttribute("aria-label") ?? "") || e.innerText.includes("Zahid")) e.style.visibility = "hidden";
  const box = document.createElement("div"); box.style.cssText = phone ? "" : "width:987px;min-width:987px"; box.append(host); main.prepend(box); main.scrollTop = 0;
}, [html, fig, phone, dark] as any);
const go = async (p: any, path: string, n: string, fig: number, phone: boolean, dark = false) => {
  await p.goto(`${base}${path}`); await p.locator("#main-content").waitFor(); await p.waitForTimeout(1100);
  await body(p, fig, phone, dark); await p.waitForTimeout(350); await p.screenshot({ path: `${out}/${n}.png` });
};
const d = await open(1440, 960);
await go(d, "/", "d-home", 0, false); await go(d, "/tasks/today", "d-part", 1, false); await go(d, "/charts/bars", "d-block", 3, false); await go(d, "/tasks/all", "d-example", 5, false);
const t = await open(1024, 960); await go(t, "/charts/bars", "t-block", 3, false);
const m = await open(390, 844); await go(m, "/", "m-home", 0, true); await go(m, "/tasks/all", "m-example", 1, true);
const names = async (p: any) => p.evaluate(() => [...document.querySelectorAll("button,a")].filter((e) => (e as HTMLElement).offsetParent).map((e) => `${e.getAttribute("aria-label") ?? ""}~${(e as HTMLElement).innerText.replace(/\s+/g, " ").slice(0, 24)}`));
console.log("PHONE", (await names(m)).join(" | ")); console.log("DESK", (await names(d)).filter((x: string) => /side|menu|close|collapse/i.test(x)).join(" | "));
await go(m, "/charts/bars", "m-tmp", 2, true);
await m.getByRole("button", { name: /Lists/ }).last().click(); await m.waitForTimeout(700); await m.evaluate(() => { for (const e of document.querySelectorAll<HTMLElement>("dialog button,dialog a")) if (e.innerText.includes("Confirm your email")) e.style.display = "none"; }); await m.screenshot({ path: `${out}/m-menu.png` });
await go(d, "/charts/bars", "d-tmp", 3, false); await d.getByRole("button", { name: /sidebar/i }).first().click(); await d.waitForTimeout(700); await d.screenshot({ path: `${out}/d-rail.png` });
const k = await open(390, 844, true); await go(k, "/charts/bars", "m-dark", 2, true, true);
await b.close(); console.log("done");
