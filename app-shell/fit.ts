import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" }); const p = await b.newPage();
for (const os of ["linux","apple","android","windows"]) for (const [w, h] of [[1440,900],[1024,700],[1180,820],[1024,560],[820,1180],[600,960],[768,600],[1366,500]]) for (const r of ["p/lestari/money/reports/suppliers","tasks/done","members/invites","settings","account/security/devices"]) {
  await p.setViewportSize({ width: w, height: h }); await p.goto("about:blank"); await p.goto(`file://${d}/index.html?shot&os=${os}&side=closed#/${r}`); await p.waitForTimeout(120);
  const x = await p.evaluate(() => { const c = document.querySelector(".side [aria-current=page]"), t = document.querySelector(".tree")!.getBoundingClientRect(); if (!c) return "no current"; const q = c.getBoundingClientRect(); return q.top < t.top - 1 || q.bottom > t.bottom - 10 ? `hidden ${Math.round(q.bottom)}>${Math.round(t.bottom)}` : ""; });
  if (x) console.log(os, w, h, r, x);
}
console.log("done"); await b.close();
