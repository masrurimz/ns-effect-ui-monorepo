import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await b.newPage({ viewport: { width: 1180, height: 760 }, deviceScaleFactor: 1.5 }); p.on("pageerror", (e) => console.log("ERR", String(e)));
for (const m of ["strip", "unfold", "swap", "flyout"]) for (const [n, h] of [["monthly", "p/lestari/money/reports/monthly"], ["tasks", "tasks/today"], ["settings", "settings"]]) {
  await p.goto("about:blank"); await p.goto(`file://${d}/index.html?theme=light&side=closed&rail=${m}#/${h}`); await p.addStyleTag({ content: ".lab{display:none}" }); await p.waitForTimeout(500);
  if (m === "flyout" && n === "monthly") { await p.locator('.side [data-a="open:fly-money"]').click(); await p.waitForTimeout(400); }
  await p.screenshot({ path: `${d}/out/r-${m}-${n}.png` });
}
await b.close();
