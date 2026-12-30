import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
// the finishing moment, frame by frame
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); await p.goto(`file://${d}/index.html?os=apple&theme=light#/home`); await p.addStyleTag({ content: ".lab{display:none}" }); await p.waitForTimeout(500);
const clip = { x: 0, y: 116, width: 390, height: 400 }; await p.screenshot({ path: `${d}/out/joy-0.png`, clip });
await p.getByRole("checkbox", { name: "Draft the invoice" }).click(); await p.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
for (const [k, t] of [[1, 90], [2, 200], [3, 700]]) { await p.evaluate((t) => document.getAnimations().forEach((a) => { a.currentTime = t; }), t); await p.screenshot({ path: `${d}/out/joy-${k}.png`, clip }); }
await b.close();
