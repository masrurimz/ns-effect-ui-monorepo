// Round 19: desktop panel granularity. Run: bun forms/round-19.ts <repo>
import { mkdirSync, writeFileSync } from "node:fs";
const repo = process.argv[2]!;
const dir = import.meta.dir;
const lucide: Record<string, [string, Record<string, string>][]> = await import(`${repo}/packages/shared-app/node_modules/lucide`);
const { chromium } = await import(`${repo}/packages/verify/node_modules/playwright-core`);
const i = (n: string, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24">${(lucide[n] ?? []).map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("")}</svg>`;

const field = (text: string, sel = false) => `<div class="field">${i("Calendar")}<span class="${sel ? "sel" : ""}">${text}</span><kbd>Enter</kbd></div>`;
const chips = (names: string[], on = -1) => `<div class="chips">${names.map((n, k) => `<span class="${k === on ? "on" : ""}">${n}</span>`).join("")}</div>`;
const head = (t = "January 2027", open = false) => `<div class="mh"><b class="${open ? "op" : ""}">${t}${i(open ? "ChevronUp" : "ChevronDown")}</b><s></s><u>${i("ChevronLeft")}</u><u>${i("ChevronRight")}</u></div>`;
// January 2027 starts on a Friday; weeks start on Monday, as on the phone drawings.
const grid = (on: number, today = 31) => {
  const cells = [...[28, 29, 30, 31].map((d) => `<i class="out ${d === today ? "td" : ""}">${d}</i>`), ...Array.from({ length: 31 }, (_, k) => `<i class="${k + 1 === on ? "on" : ""} ${k + 1 === 14 ? "hv" : ""}">${k + 1}</i>`)];
  return `<div class="wk">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => `<i>${d}</i>`).join("")}</div><div class="dg">${cells.join("")}</div>`;
};
const cal = (on: number) => `<div class="cal">${head()}${grid(on)}</div>`;
const times = (list: string[], on: string) => `<div class="times"><em>Time</em><div class="tl">${list.map((t) => `<span class="${t === on ? "on" : ""}">${t}</span>`).join("")}</div></div>`;
const slots = ["12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30"];
const foot = (l = "No due date", r = "Done") => `<div class="ft"><span class="q">${l}</span><s></s><span class="p">${i("Check")}${r}</span></div>`;
const months = `<div class="cal">${head("2027", true)}<div class="mg">${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((m, k) => `<i class="${k === 0 ? "on" : ""}">${m}</i>`).join("")}</div></div>`;

const A = (inner = "", mid = cal(1)) => `<div class="pn a ${inner}">${field("Fri 1 Jan 2027, 14:30")}${chips(["Today", "Tomorrow", "Next week"], 1)}<div class="row">${mid}${times(slots, "14:30")}</div>${foot()}</div>`;
const rail = [["Today", "Thu 31"], ["Tomorrow", "Fri 1"], ["This weekend", "Sat 2"], ["Next week", "Thu 7"], ["Next month", "Sun 31"]];
const B = `<div class="pn b"><div class="rail">${rail.map(([a, b], k) => `<span class="${k === 1 ? "on" : ""}">${a}<em>${b}</em></span>`).join("")}<s></s><span>No due date</span></div><div class="bd">${cal(1)}<div class="tr"><em>Time</em><span class="tf">14:30</span>${chips(["09:00", "13:00", "17:00"])}</div>${foot("Cancel")}</div></div>`;
const C = `<div class="pn c">${chips(["Today", "Tomorrow", "Next week"], 1)}${cal(1)}<div class="tr"><em>Time</em><span class="tf">14:30</span>${chips(["09:00", "13:00", "17:00"])}</div>${foot()}</div>`;
const dateOnly = `<div class="pn d">${field("Fri 1 Jan 2027")}${chips(["Today", "Yesterday", "Last week"])}${cal(1)}</div>`;
const monthYear = `<div class="pn d">${field("Fri 1 Jan 2027")}${chips(["Today", "Yesterday", "Last week"])}${months}</div>`;
const dialog = `<div class="dlgw"><div class="dlg"><h3>New task${i("X")}</h3><div class="cd"><small>Title</small><b class="big">Order the lamps</b></div><div class="cd two"><div><small class="br">Due</small><div class="seg"><span>Today</span><span>Tomorrow</span><span class="on">Fri 1 Jan, 14:30</span></div></div><div><small>Priority</small><div class="seg"><span>Low</span><span class="on">Normal</span><span>High</span></div></div></div><div class="cd"><small>Tag</small><b>General</b></div><div class="ln">${i("Plus")}Add notes</div><div class="ft"><s></s><span class="g">Cancel</span><span class="p">Create</span></div></div>${A("fl")}</div>`;

const fig = (cap: string, sub: string, inner: string, pick = false, cls = "") => `<figure><figcaption class="${pick ? "pick" : ""}"><b>${cap}</b>${sub}</figcaption><div class="st ${cls}">${inner}</div></figure>`;
const col = (name: string, list: string[], on: string) => `<div class="tc"><em>${name}</em><div class="tl">${list.map((t) => `<span class="${t === on ? "on" : ""}">${t}</span>`).join("")}</div></div>`;
const hm = (min: string[], on: string) => `<div class="hm">${col("Hour", ["10", "11", "12", "13", "14", "15", "16", "17", "18"], "14")}${col("Min", min, on)}</div>`;
const G = (typed: string, min: string[], on: string) => `<div class="pn a g19">${field(typed)}${chips(["Today", "Tomorrow", "Next week"], 1)}<div class="row">${cal(1)}${hm(min, on)}</div>${foot()}</div>`;
const five = G("Fri 1 Jan 2027, 14:35", ["15", "20", "25", "30", "35", "40", "45", "50", "55"], "35");
const quarter = G("Fri 1 Jan 2027, 14:45", ["00", "15", "30", "45"], "45");
const exact = G("Fri 1 Jan 2027, 14:37", ["20", "25", "30", "35", "37", "40", "45", "50", "55"], "37");
const monthOnly = `<div class="pn d">${field("January 2027")}${chips(["This month", "Last month"])}${months.replace(/<b class="op">2027.*?<\/b>/u, "<b>2027</b>")}</div>`;
const yearOnly = `<div class="pn d">${field("2027")}${chips(["This year", "Last year"])}<div class="cal"><div class="mh"><b>2020 to 2031</b><s></s><u>${i("ChevronLeft")}</u><u>${i("ChevronRight")}</u></div><div class="mg">${Array.from({ length: 12 }, (_, k) => `<i class="${2020 + k === 2027 ? "on" : ""}">${2020 + k}</i>`).join("")}</div></div></div>`;
const boards: Record<string, string> = {
  "70-desktop-granularity-time": fig("Every 5 minutes", "Hour, then minute. Same steps as the phone", five, true) + fig("Every 15 minutes", "A form can ask for bigger steps", quarter) + fig("Any minute", "Type 14:37 and it joins the list", exact) + fig("Dark", "Same", five, false, "dark"),
  "71-desktop-granularity-date": fig("Day", "One click picks and closes", dateOnly) + fig("Month", "For a monthly report", monthOnly) + fig("Year", "For a yearly report", yearOnly),
};
const css = `
@font-face{font-family:Inter;src:url(inter.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0}body{font:14px/20px Inter;background:#d9dade;width:max-content}
section{display:flex;gap:28px;padding:28px;align-items:flex-start}
figcaption{font-size:14px;color:#5d5b61;margin-bottom:12px;max-width:430px}figcaption b{display:block;color:#19181b;font-size:16px;line-height:24px}figcaption.pick b::after{content:"My pick";margin-left:8px;background:#643b9a;color:#fff;border-radius:99px;padding:2px 9px;font-size:12px}
.st{--card:#fff;--bg:#f5f5f7;--fg:#19181b;--mf:#5d5b61;--line:#e4e3e7;--track:#eeedf1;--b:#643b9a;--onb:#fff;--soft:#e7ddfb;--ons:#512e81;background:var(--bg);color:var(--fg);border-radius:20px;padding:24px}
.dark{--card:#222124;--bg:#161518;--fg:#f1eff4;--mf:#b9b5c0;--line:#37343c;--track:#312f36;--b:#cdb4ff;--onb:#2c1450;--soft:#43326a;--ons:#e9dcff}
.i{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.pn{background:var(--card);border-radius:20px;padding:12px;box-shadow:0 0 0 .5px color-mix(in oklab,var(--fg) 14%,transparent),0 18px 44px -16px #0006;display:flex;flex-direction:column;gap:12px}
.a{width:420px}.c,.d{width:308px}.b{flex-direction:row;gap:0;padding:0;width:494px;overflow:hidden}
.field{display:flex;align-items:center;gap:9px;height:42px;border-radius:12px;background:var(--track);padding:0 12px;font-weight:600;font-size:15px}.field .i{color:var(--mf)}.field span{flex:1}kbd{font:500 11.5px/18px Inter;color:var(--mf);border-radius:6px;padding:0 6px;background:var(--card)}
.chips{display:flex;gap:6px}.chips span{flex:1;text-align:center;height:32px;line-height:32px;border-radius:10px;background:var(--track);font-weight:600;font-size:13px;white-space:nowrap}.chips .on{background:var(--soft);color:var(--ons)}
.row{display:flex;gap:12px}.cal{width:284px}.mh{display:flex;align-items:center;height:32px;margin-bottom:4px}.mh b{font-weight:650;font-size:14.5px;display:flex;align-items:center;gap:4px;padding:0 9px;height:30px;border-radius:9px}.mh .op{background:var(--soft);color:var(--ons)}.mh s,.ft s,.rail s{flex:1}.mh u{width:32px;height:32px;display:grid;place-items:center;color:var(--mf)}
.wk,.dg{display:grid;grid-template-columns:repeat(7,1fr)}.wk i{font-style:normal;text-align:center;font-size:12px;color:var(--mf);height:24px;line-height:24px}.dg i{font-style:normal;height:36px;margin:1px 2px;border-radius:12px;corner-shape:squircle;display:grid;place-items:center;font-variant-numeric:tabular-nums;font-weight:500;position:relative}.dg .out{color:var(--mf);opacity:.6}.dg .td{opacity:1;color:var(--b);font-weight:700}.dg .td::after{content:"";position:absolute;bottom:4px;width:4px;height:4px;border-radius:9px;background:var(--b)}.dg .hv{background:var(--track)}.dg .on,.mg .on{background:var(--b);color:var(--onb);font-weight:700}
.times{flex:1;border-left:1px solid var(--line);padding-left:12px;height:276px;display:flex;flex-direction:column}.times em,.tr em{font-style:normal;font-size:12.5px;font-weight:500;color:var(--mf);line-height:32px}.tl{flex:1;overflow:hidden;display:flex;flex-direction:column;justify-content:center;gap:2px;mask-image:linear-gradient(transparent,#000 14%,#000 86%,transparent)}.tl span{flex:none;height:32px;line-height:32px;text-align:center;border-radius:10px;font-variant-numeric:tabular-nums;font-weight:500}.tl .on{background:var(--b);color:var(--onb);font-weight:700}
.ft{display:flex;align-items:center;gap:8px}.ft span{height:36px;border-radius:12px;padding:0 14px;display:flex;align-items:center;gap:6px;font-weight:650;font-size:13.5px}.ft .q{color:var(--mf);padding:0 9px}.ft .p{background:var(--b);color:var(--onb)}.ft .g{background:var(--track)}
.rail{width:184px;background:var(--bg);padding:12px 8px;display:flex;flex-direction:column;gap:2px;border-right:1px solid var(--line)}.rail span{display:flex;justify-content:space-between;height:36px;line-height:36px;padding:0 10px;border-radius:10px;font-weight:500;font-size:13.5px}.rail em{font-style:normal;color:var(--mf);font-size:12.5px}.rail .on{background:var(--soft);color:var(--ons);font-weight:650}.rail .on em{color:inherit}.bd{padding:12px;display:flex;flex-direction:column;gap:12px}
.tr{display:flex;align-items:center;gap:8px;border-top:1px solid var(--line);padding-top:12px}.tr .chips{flex:1}.tf{width:62px;height:32px;line-height:32px;text-align:center;border-radius:10px;background:var(--track);font-weight:650;font-variant-numeric:tabular-nums}.tr .chips span{font-weight:500;background:none;box-shadow:inset 0 0 0 1px var(--line);font-variant-numeric:tabular-nums}
.mg{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding-top:4px}.mg i{font-style:normal;height:52px;border-radius:14px;corner-shape:squircle;display:grid;place-items:center;font-weight:600;background:var(--track)}
.dlgw{position:relative;width:640px;height:640px}.dlg{width:500px;background:var(--bg);border-radius:22px;padding:18px;display:flex;flex-direction:column;gap:12px;box-shadow:0 0 0 .5px #0003,0 24px 60px -20px #0006}.dlg h3{display:flex;justify-content:space-between;font-size:17px;line-height:24px}.cd{background:var(--card);border-radius:18px;padding:10px 14px}.cd small{display:block;font-size:12.5px;line-height:16px;font-weight:500;color:var(--mf);margin-bottom:3px}.cd .br{color:var(--b)}.big{font-size:22px;line-height:28px}.two{display:grid;gap:10px}.seg{display:flex;background:var(--track);border-radius:12px;padding:3px}.seg span{flex:1;text-align:center;line-height:32px;border-radius:9px;color:var(--mf);font-weight:500;white-space:nowrap}.seg .on{background:var(--soft);color:var(--ons);font-weight:650}.ln{color:var(--b);font-weight:600;display:flex;gap:6px;align-items:center}.fl{position:absolute;left:200px;top:208px}
.g19{width:444px}.hm{flex:1;display:flex;gap:4px;border-left:1px solid var(--line);padding-left:10px;height:276px}.tc{flex:1;min-width:0;display:flex;flex-direction:column;text-align:center}.tc em{font-style:normal;font-size:12.5px;font-weight:500;color:var(--mf);line-height:32px}
img{display:block;border-radius:12px}`;
mkdirSync(`${dir}/pictures`, { recursive: true });
writeFileSync(`${dir}/round-19.html`, `<!doctype html><meta charset=utf8><style>${css}</style>${Object.entries(boards).map(([k, v]) => `<section id="b${k}">${v}</section>`).join("")}`);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await b.newPage({ deviceScaleFactor: 1.5, viewport: { height: 900, width: 2200 } });
await p.goto(`file://${dir}/round-19.html`);
await p.evaluate(() => document.fonts.ready);
console.log("cut off", await p.evaluate(() => [...document.querySelectorAll(".chips span,.seg span,.field,.ft span,.rail span,.tl span")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)));
console.log("empty icons", await p.evaluate(() => [...document.querySelectorAll("svg.i")].filter((e) => !e.innerHTML).length));
for (const k of Object.keys(boards)) await p.locator(`#b${k}`).screenshot({ path: `${dir}/pictures/${k}.png` });
await b.close();
