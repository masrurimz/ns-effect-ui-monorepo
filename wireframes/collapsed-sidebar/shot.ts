import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await b.newPage({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1.5 }); p.on("pageerror", (e) => console.log(String(e)));
await p.goto(`file://${d}/wire.html`); await p.evaluate(() => document.fonts.ready);
for (const s of await p.locator("section").all()) await s.screenshot({ path: `${d}/w${await s.getAttribute("id")}.png` });
await b.close();
