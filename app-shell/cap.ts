import { chromium } from "/home/zahid/work/labs/ns-effect-ui/packages/verify/node_modules/playwright-core";
const d = import.meta.dir, b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
for (const [n, w, qs, h] of [["b-home",390,"look=bold","home"],["b-tasks",390,"look=bold","tasks/today"],["home",390,"","home"],["tasks",390,"","tasks/today"],["dark",390,"theme=dark&colour=2","home"],["desk",1280,"","tasks/today"],["deskh",1280,"colour=2","home"],...["acme","clinic","shop","plain"].map((a) => [`a-${a}`,390,`in=0&code=482&email=dewi@example.com&app=${a}`,"code"])] as any) {
  const p = await b.newPage({ viewport: { width: w, height: w === 390 ? 844 : 800 }, deviceScaleFactor: w === 390 ? 1.5 : 1.2 }); await p.goto(`file://${d}/index.html?shot&${qs.includes("theme") ? qs : `theme=light&${qs}`}#/${h}`); await p.waitForTimeout(900); await p.screenshot({ path: `${d}/out/z-${n}.png` }); await p.close(); }
await b.close();
