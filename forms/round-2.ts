// Throwaway design boards for forms. Run: bun forms/build.ts <repo with node_modules>
import { mkdirSync } from "node:fs";

const repo = process.argv[2] ?? `${process.env.HOME}/work/labs/ns-effect-ui`;
const lucide: Record<string, [string, Record<string, string>][]> = await import(
  `${repo}/packages/shared-app/node_modules/lucide`
);
const { chromium } = await import(`${repo}/packages/verify/node_modules/playwright-core`);
const dir = import.meta.dir;
mkdirSync(`${dir}/pictures`, { recursive: true });

const i = (name: string, cls = "") =>
  `<svg class="i ${cls}" viewBox="0 0 24 24">${(lucide[name] ?? []).map(([tag, a]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("")}</svg>`;

const SHAPES: Record<string, [number, number]> = { flower: [6, 0.1], clover: [4, 0.13], star: [5, 0.1] };
const blob = (kind: string) => {
  const [n, a] = SHAPES[kind] ?? [6, 0.1];
  return `M${Array.from({ length: 180 }, (_, t) => {
    const w = (t / 180) * 2 * Math.PI;
    const r = (48 * (1 + a * Math.cos(n * w))) / (1 + a);
    return `${(50 + r * Math.sin(w)).toFixed(1)} ${(50 - r * Math.cos(w)).toFixed(1)}`;
  }).join("L")}Z`;
};
const tile = (text: string, kind = "flower", cls = "", fill = "") =>
  `<span class="sh ${cls}"><svg viewBox="0 0 100 100"><path d="${blob(kind)}" ${fill ? `style="fill:${fill}"` : ""}/></svg><span>${text}</span></span>`;
const person = (ini: string, cls = "") => `<span class="who ${cls}">${ini}</span>`;

const sort = () => i("ChevronsUpDown", "end");
interface Row { icon?: string; lead?: string; label: string; value?: string; body?: string; end?: string; cls?: string; note?: string }
const row = ({ icon, lead, label, value = "", body = "", end = "", cls = "", note = "" }: Row) =>
  `<div class="row ${cls}">${lead ?? (icon ? `<span class="tilei">${i(icon)}</span>` : "")}<div class="grow"><div class="lb">${label}</div>${value ? `<div class="val">${value}</div>` : ""}${body}${note ? `<div class="msg">${i("CircleAlert")}${note}</div>` : ""}</div>${end}</div>`;
const group = (rows: string[], title = "") => `<section>${title ? `<h2>${title}</h2>` : ""}<div class="card">${rows.join("")}</div></section>`;
const seg = (items: string[], on: string) => `<div class="seg">${items.map((x) => `<span class="${x === on ? "on" : ""}">${x}</span>`).join("")}</div>`;
const chips = (items: [string, string][], on: string) =>
  `<div class="chips">${items.map(([ic, x]) => `<span class="chip ${x === on ? "on" : ""}">${ic ? i(ic) : ""}${x}</span>`).join("")}</div>`;
const btn = (t: string, cls = "pri", ic = "") => `<span class="btn ${cls}">${ic ? i(ic) : ""}${t}</span>`;
const add = (ic: string, t: string) => `<span class="add">${i(ic)}${t}</span>`;
const top = (title: string, action = "") => `<div class="top"><b>${title}</b>${action}</div>`;
const caret = '<span class="caret"></span>';
const swatches = (on: string) =>
  `<div class="sws">${[["blue", "#005998"], ["honey", "#744c00"], ["indigo", "#4446a6"], ["plum", "#80306f"], ["slate", "#4c5761"], ["violet", "#643b9a"]].map(([n, c]) => `<span class="sw ${n === on ? "on" : ""}" style="--s:${c}">${n === on ? i("Check") : ""}</span>`).join("")}</div>`;

interface Phone { cap: string; sub?: string; body: string; up: string; here: string; hue?: string; dark?: boolean; sheet?: string; pick?: boolean }
const phone = ({ cap, sub = "", body, up, here, hue = "violet", dark, sheet = "", pick }: Phone) =>
  `<figure class="${pick ? "pick" : ""}"><figcaption><b>${cap}</b>${sub}</figcaption><div class="ph ${hue} ${dark ? "dark" : ""}"><div class="pg">${body}</div><div class="crumb">${i("CornerLeftUp")}<span>${up}</span><em>/</em><b>${here}</b></div>${sheet ? `<div class="scrim"></div><div class="sheet"><div class="grab"></div>${sheet}</div>` : ""}</div></figure>`;


// ---------- round 2: single-line rows, the action in the bottom bar
const ln = (label: string, value: string, end = "", cls = "") => `<div class="ln ${cls}"><span class="k">${label}</span><div class="v">${value}</div>${end}</div>`;
const rows = (...r: string[]) => `<div class="card">${r.join("")}</div>`;
interface P2 { cap: string; sub: string; body: string; up: string; here: string; act?: string; hue?: string; dark?: boolean; pick?: boolean; sheet?: string; kb?: string; float?: string; tall?: boolean; slim?: boolean; end?: boolean }
const p2 = ({ cap, sub, body, up, here, act = "", hue = "violet", dark, pick, sheet = "", kb = "", float = "", tall = true, slim = true, end = false }: P2) =>
  `<figure class="${pick ? "pick" : ""}"><figcaption><b>${cap}</b>${sub}</figcaption><div class="ph r2 ${hue} ${dark ? "dark" : ""} ${tall ? "" : "short"} ${slim ? "slim" : ""} ${end ? "end" : ""} ${kb ? "typing" : ""}"><div class="pg">${body}</div>${float}<div class="crumb">${i("CornerLeftUp")}<span>${up}</span><em>/</em><b class="grow">${here}</b>${act}</div>${kb}${sheet ? `<div class="scrim"></div><div class="sheet"><div class="grab"></div>${sheet}</div>` : ""}</div></figure>`;
const save = (t: string) => btn(t, "pri bar");
const fab = (t: string, icon = "Check") => `<span class="fab">${i(icon)}${t}</span>`;
const title = (label: string, v: string, hint = "") => `<div class="hero"><div class="lb">${label}</div><div class="big">${v}</div>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
const taskRows = rows(
  ln("Due", seg(["Today", "Tomorrow", "Pick"], "Tomorrow")),
  ln("Priority", seg(["Low", "Normal", "High"], "Normal")),
  ln("Project", "Rumah Lestari", sort()),
  ln("For", `${person("DL", "xs")}You`, sort()),
  ln("Tag", "General", sort()),
  ln("Notes", '<span class="mut">Add a note</span>'),
);
const keys = `<div class="kb">${["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((r) => `<div>${[...r].map((k) => `<span>${k}</span>`).join("")}</div>`).join("")}<div><span class="sp">space</span><span class="nx">next</span></div></div>`;
const more = rows(ln("Repeat", "Never", sort()), ln("Remind", "One hour before", sort())) + rows(ln("Files", '<span class="mut">None yet</span>'), ln("Colour", "None", sort()));
const act1 = p2({ cap: "Last round", sub: "Button inside the bar, so the bar is tall", up: "Tasks", here: "New task", act: save("Create"), slim: false, tall: false, body: title("New task", `Order the lamps${caret}`) + taskRows });
const act2 = p2({ cap: "Floating, but lower", sub: "Uses the empty corner of the slim bar", up: "Tasks", here: "New task", float: fab("Create"), pick: true, tall: false, body: title("New task", `Order the lamps${caret}`) + taskRows });
const act3 = p2({ cap: "Scrolled to the end", sub: "The last row still clears the button", up: "Tasks", here: "New task", float: fab("Create"), end: true, tall: false, body: title("New task", "Order the lamps") + taskRows + more });
const act4 = p2({ cap: "While typing", sub: "The bar hides, the button stays", up: "Tasks", here: "New task", float: fab("Create"), tall: false, body: title("New task", `Order the lamps${caret}`) + taskRows, kb: keys });

const inv = (cls = "") => `<div class="hero ${cls}"><div class="lb">Amount</div><div class="big num"><i>IDR</i> 12.500.000${caret}</div><div class="bud"><span style="width:62%"></span><span class="new" style="width:5.2%"></span></div><div class="hint">IDR 78.700.000 left of the budget after this</div></div>`;
const f1 = p2({ cap: "Add invoice", sub: "Six fields, no scrolling", up: "Invoices", here: "Add invoice", float: fab("Save"), hue: "honey", body: inv() + rows(ln("Supplier", "Toko Bangunan Jaya", sort()), ln("Category", seg(["Materials", "Labour"], "Materials")), ln("Issued", "Today, Dec 31", sort()), ln("Photo", '<span class="mut">Take or choose</span>', i("Camera", "end")), ln("Note", '<span class="mut">Add a note</span>')) });
const f2 = p2({ cap: "New project", sub: "The dates share one line", up: "All projects", here: "New project", float: fab("Create"), hue: "blue", body: `<div class="hero id">${tile("KS", "clover", "lg")}<div class="grow"><div class="lb">Name</div><div class="big">Kopi Senja${caret}</div></div></div>` + rows(ln("Colour", swatches("blue")), ln("Dates", 'Jan 5 <span class="mut">to</span> Mar 27', '<span class="tag">12 weeks</span>'), ln("Budget", "IDR 240.000.000"), ln("Note", '<span class="mut">Add a note</span>')) });
const f3 = p2({ cap: "Task", sub: "Like the original, but every row can be tapped", up: "Today", here: "Task", float: fab("Done"), body: `<div class="hero"><div class="lb sv">${i("Check")}Saved</div><div class="big">Send the venue deposit</div></div>` + rows(ln("Due", "Sat, 7:15 AM", sort()), ln("Stage", seg(["To do", "Doing", "Done"], "Doing")), ln("Priority", "High", sort()), ln("Project", "Rumah Lestari", sort()), ln("For", `${person("SW", "xs b")}Sari Wulandari`, sort()), ln("Tag", "Events", sort()), ln("Notes", '<span class="long">Ask Sari for the bank details before paying. The venue holds the date until Saturday.</span>')) + `<div class="del">${i("Trash2")}Delete task</div>` });
const f4 = p2({ cap: "When something is wrong", sub: "The message sits in its own row", up: "Invoices", here: "Add invoice", float: fab("Save"), hue: "honey", dark: true, body: `<div class="hero bad"><div class="lb">Amount</div><div class="big num"><i>IDR</i> 0${caret}</div><div class="msg">${i("CircleAlert")}Type an amount above 0</div></div>` + rows(ln("Supplier", `<span class="mut">Pick or type</span><div class="msg">${i("CircleAlert")}Pick a supplier</div>`, sort(), "bad"), ln("Category", seg(["Materials", "Labour"], "Labour")), ln("Issued", "Today, Dec 31", sort()), ln("Photo", '<span class="mut">Take or choose</span>', i("Camera", "end")), ln("Note", '<span class="mut">Add a note</span>')) });

const sec = (items: [string, string][]) => `<div class="secs">${items.map(([t, st]) => `<span class="${st}">${st === "ok" ? i("Check") : ""}${t}</span>`).join("")}</div>`;
const t1 = p2({ cap: "Long form", sub: "Short sections, saved as you go", up: "Trips", here: "Register a group", float: fab("Next", "ArrowRight"), body: `<div class="hero sm"><div class="big">Register a group</div><div class="hint">2 of 4 parts done. Saved just now</div></div>` + sec([["Group", "ok"], ["People", "ok"], ["Travel", "on"], ["Review", ""]]) + rows(ln("Going by", seg(["Bus", "Car", "Train"], "Bus")), ln("Arrive", `<span class="two2"><span>Sat, Jan 9</span><span>06.30</span></span>`), ln("Leave", `<span class="two2"><span>Sun, Jan 10</span><span class="mut">Time</span></span>`), ln("Same way back", '<span class="tg on"></span>', "", "wide"), ln("Notes", '<span class="mut">Anything we should know</span>')) });
const t2 = p2({ cap: "Check and send", sub: "Lists what is missing, with a way back to it", up: "Trips", here: "Register a group", float: fab("Send", "Send"), body: `<div class="hero sm"><div class="big">Register a group</div><div class="hint">2 of 4 parts done. Saved just now</div></div>` + sec([["Group", "ok"], ["People", "ok"], ["Travel", "bad2"], ["Review", "on"]]) + `<div class="miss">${i("CircleAlert")}<div class="grow"><b>One thing left</b>Pick a time to leave</div><span>Fix</span></div>` + rows(ln("Group", "Warga RT 05", '<span class="ed">Edit</span>'), ln("People", "16 people", '<span class="ed">Edit</span>'), ln("Travel", "Bus, arriving Sat 06.30", '<span class="ed">Edit</span>')) });
const t3 = p2({ cap: "Lines with a total", sub: "One line opens at a time", up: "Budget", here: "Edit lines", float: fab("Save"), hue: "honey", body: `<div class="hero sm"><div class="lb">Total</div><div class="big num sm"><i>IDR</i> 14.250.000</div></div>` + rows(ln("Cement, 40 sacks", "3.000.000", "", "money"), `<div class="open"><div class="big3">Floor tiles${caret}</div><div class="calc"><span><small>Amount</small>45 m²</span><em>×</em><span><small>Price</small>250.000</span><em>=</em><b>11.250.000</b></div></div>`, `<div class="ln newl">${i("Plus")}<b>Add a line</b></div>`) });
const days = Array.from({ length: 31 }, (_, k) => k + 1);
const t4 = p2({ cap: "Pick one thing", sub: "The button says what you picked", up: "Tasks", here: "New task", body: title("New task", "Order the lamps") + taskRows, sheet: `<div class="sttl"><b>Due</b>${i("X")}</div><div class="cal"><b>January 2027</b><div class="g">${["M", "T", "W", "T", "F", "S", "S"].map((x) => `<i>${x}</i>`).join("")}<s></s><s></s><s></s><s></s>${days.map((n) => `<span class="${n === 9 ? "on" : ""} ${n === 1 ? "td" : ""}">${n}</span>`).join("")}</div></div>` + `<div class="card flat">${ln("Time", "7:15 AM", sort())}</div><div class="foot">${btn("No date", "ghost")}${btn("Set Sat, Jan 9")}</div>` });

const css2 = `.r2{height:690px}.r2.short{height:640px}.r2 .pg{padding:22px 14px 14px;gap:14px}.r2 .crumb{height:64px;padding:0 10px 0 16px;flex:none}.btn.bar{min-height:44px;padding:0 18px;font-size:14.5px;border-radius:12px}.btn.bar .i{color:inherit}
.ln{display:flex;align-items:center;gap:10px;min-height:48px;padding:5px 12px 5px 14px;position:relative}.ln+.ln:before{content:"";position:absolute;left:14px;right:0;top:0;height:1px;background:var(--line)}.ln .k{width:72px;flex:none;font-size:14px;color:var(--mf)}.ln .v{flex:1;min-width:0;font-size:15px;line-height:21px;font-weight:560}.ln .v .long{font-size:14.5px;line-height:21px;display:block;padding:7px 0}.ln:has(.long),.ln.bad{align-items:flex-start}.ln:has(.long) .k{padding-top:14px;line-height:16px}.ln.bad{background:var(--badw);padding-top:12px;padding-bottom:10px}.ln .msg{font-size:13px;margin-top:2px}.ln .end{color:var(--mf);width:16px;height:16px}.ln .seg{margin:0}.ln .seg span{line-height:32px;font-size:13.5px}.ln .sws{margin:0;max-width:none}.ln .sw{width:30px;height:30px}.ln .sw.on{box-shadow:0 0 0 2px var(--card),0 0 0 4px var(--s)}.ln .sw .i{width:15px;height:15px}
.ln.wide .k{width:auto;flex:1;color:var(--fg);font-size:15px;font-weight:560}.ln.wide .v{flex:none}.tg{display:block;width:46px;height:28px;border-radius:99px;background:var(--br);position:relative}.tg:after{content:"";position:absolute;right:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff}
.ln.money .k{width:auto;flex:1;color:var(--fg);font-size:15px}.ln.money .v{flex:none;font-variant-numeric:tabular-nums}
.who.xs{width:22px;height:22px;font-size:9px;margin-right:7px}.ln .v:has(.xs){display:flex;align-items:center}.r2 .hero{padding:0 4px}.r2 .hero .big{font-size:26px;line-height:32px}.r2 .hero .num{font-size:36px;line-height:42px}.r2 .hero.sm .big{font-size:22px;line-height:28px}.r2 .hero .num.sm{font-size:28px;line-height:34px}.sh.lg{width:58px;height:58px;font-size:18px}.lb.sv{display:flex;align-items:center;gap:5px}.lb.sv .i{width:14px;height:14px;color:#0b7a46}
.r2.slim .crumb{height:44px;padding:0 84px 2px 16px}.r2.end .pg>*{flex:none}.r2.end .pg{justify-content:flex-end;padding-bottom:36px}.r2.typing .crumb{display:none}.r2.typing .fab{bottom:218px}.fab .i{color:inherit;width:21px;height:21px}.fab{position:absolute;right:12px;bottom:10px;width:60px;height:58px;border-radius:18px;background:var(--br);color:var(--bf);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11.5px;font-weight:650;gap:2px;box-shadow:0 6px 18px -6px #0006;z-index:2}
.kb{background:#cfd0d6;margin-top:0;padding:8px 5px 26px;display:flex;flex-direction:column;gap:8px;flex:none}.kb div{display:flex;gap:5px;justify-content:center}.kb span{width:33px;height:38px;border-radius:7px;background:#fff;display:grid;place-items:center;font-size:18px}.kb .sp{flex:1;font-size:14px}.kb .nx{width:86px;font-size:14px;background:#b9bcc6}
.del{display:flex;align-items:center;gap:8px;color:var(--bad);font-weight:580;padding:4px 14px}.del .i{width:16px;height:16px}
.secs{display:flex;gap:4px;background:var(--mut);border-radius:13px;padding:3px}.secs span{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:38px;border-radius:10px;font-weight:580;font-size:13.5px;color:var(--mf)}.secs .i{width:14px;height:14px;color:#0b7a46}.secs .on{background:var(--card);color:var(--fg);box-shadow:0 1px 3px #0002}.secs .bad2{color:var(--bad)}
.two2{display:flex;gap:8px}.two2 span{flex:1;background:var(--bg);border-radius:9px;padding:0 11px;line-height:36px}.miss{display:flex;align-items:center;gap:11px;background:var(--badw);color:var(--bad);border-radius:14px;padding:11px 14px;font-size:14px}.miss b{display:block}.miss>span,.ed{font-weight:640;color:var(--bad)}.ed{color:var(--sf);font-size:14px}
.open{padding:12px 14px 14px;background:var(--wa);display:flex;flex-direction:column;gap:10px}.big3{font-size:17px;font-weight:640}.calc{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:560;font-variant-numeric:tabular-nums}.calc span{background:var(--card);border-radius:10px;padding:6px 11px}.calc small{display:block;font-size:12px;line-height:15px;color:var(--mf);font-weight:450}.calc em{font-style:normal;color:var(--mf)}.calc b{margin-left:auto}.newl{color:var(--sf)}.newl .i{width:17px;height:17px}
.cal b{font-size:15px}.cal .g{display:grid;grid-template-columns:repeat(7,1fr);margin-top:6px;text-align:center}.cal i{font-style:normal;font-size:12px;color:var(--mf);line-height:22px}.cal span{height:40px;display:grid;place-items:center;border-radius:12px;font-size:15px}.cal .on{background:var(--br);color:var(--bf);font-weight:660}.cal .td{color:var(--br);font-weight:660}.r2 .sheet .card{margin:0}`;
const css = `@font-face{font-family:Inter;src:url(inter.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0}body{font:400 14px/20px Inter,sans-serif;background:#d9d8dd;color:#19181b;-webkit-font-smoothing:antialiased}
.violet{--bg:#f5f5f7;--card:#fff;--fg:#19181b;--frame:#eae9ed;--line:#e6e5e9;--mut:#e4e3e7;--mf:#565459;--br:#643b9a;--bf:#fff;--so:#e7ddfb;--sf:#512e81;--wa:#f1eef9}
.honey{--bg:#f6f5f3;--card:#fff;--fg:#1a1816;--frame:#ece9e5;--line:#e8e5e1;--mut:#e6e3e0;--mf:#585550;--br:#744c00;--bf:#fff;--so:#ede1d1;--sf:#5f3d00;--wa:#f4efe9}
.blue{--bg:#f3f5f7;--card:#fff;--fg:#17191b;--frame:#e6eaed;--line:#e2e6ea;--mut:#e1e4e8;--mf:#525659;--br:#005998;--bf:#fff;--so:#d0e6f9;--sf:#00487e;--wa:#e9f1f9}
.violet,.honey,.blue{--bad:#b42318;--badw:#fdf0ee;color:var(--fg)}
.honey.dark{--bg:#171513;--card:#23211f;--fg:#f0eeec;--frame:#0d0b08;--line:#33302d;--mut:#322f2c;--mf:#bbb6b0;--br:#f0bd6a;--bf:#2a1a00;--so:#44351f;--sf:#f5cf94;--wa:#2a241c;--bad:#ffb4a8;--badw:#3a201c}
.i{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.grow{flex:1;min-width:0}
.board{display:flex;gap:36px;padding:34px 36px 40px;width:max-content;align-items:flex-start}figure{margin:0}figcaption{padding:0 4px 14px;color:#565459;display:flex;flex-direction:column;gap:1px}figcaption b{color:#19181b;font-size:16px;line-height:22px}.pick figcaption{color:#643b9a;font-weight:640}
.ph{width:390px;height:760px;background:var(--frame);border-radius:38px;overflow:hidden;position:relative;display:flex;flex-direction:column;box-shadow:0 0 0 1px #0002,0 24px 50px -26px #0006}
.pg{flex:1;background:var(--bg);border-radius:0 0 22px 22px;padding:20px 16px;display:flex;flex-direction:column;gap:16px;overflow:hidden}
.crumb{height:60px;padding:0 18px 6px;display:flex;align-items:center;gap:8px;font-size:13px;color:var(--mf)}.crumb b{font-size:14px;color:var(--fg)}.crumb em{font-style:normal;opacity:.6}.crumb .i{width:16px;height:16px}
.top{display:flex;align-items:center;justify-content:space-between;min-height:44px}.top b{font-size:18px;letter-spacing:-.01em}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 20px;border-radius:12px;font-weight:620;font-size:15px}.btn.sm{min-height:44px;padding:0 18px;font-size:14px}.btn.pri{background:var(--br);color:var(--bf)}.btn.ghost{background:var(--mut);color:var(--fg)}.btn.danger{background:#b42318;color:#fff}.btn.sq{padding:0;width:48px;color:#b42318}
.lb{font-size:13px;line-height:18px;color:var(--mf)}.val{font-size:16px;line-height:22px;font-weight:560;letter-spacing:-.005em}.val .long{font-weight:420;font-size:15px}.mut{color:var(--mf);font-weight:420}
.hero{padding:4px 4px 2px;display:flex;flex-direction:column;gap:3px}.hero .big{font-size:28px;line-height:36px;font-weight:680;letter-spacing:-.025em}.hero .num{font-size:36px;line-height:44px;font-variant-numeric:tabular-nums}.num i{font-style:normal;font-size:18px;font-weight:560;color:var(--mf);letter-spacing:0;margin-right:4px}.hero.id{flex-direction:row;align-items:center;gap:16px}.hint{font-size:13px;line-height:18px;color:var(--mf)}
.caret{display:inline-block;width:2px;height:1.05em;background:var(--br);vertical-align:-.16em;margin-left:3px;border-radius:2px}
.bud{height:8px;border-radius:8px;background:var(--mut);display:flex;gap:2px;overflow:hidden;margin:8px 0 5px}.bud span{background:var(--br);opacity:.42}.bud .new{opacity:1;border-radius:0 8px 8px 0}
.card{background:var(--card);border-radius:16px;overflow:hidden}.card.flat{background:var(--bg)}section h2{font-size:14px;padding:0 4px 8px}
.row{display:flex;align-items:center;gap:13px;min-height:64px;padding:10px 14px;position:relative}.row+.row:before{content:"";position:absolute;left:59px;right:0;top:0;height:1px;background:var(--line)}.row .end{color:var(--mf);width:16px;height:16px}
.row.focus{background:var(--wa);box-shadow:inset 0 0 0 2px var(--br);border-radius:16px}.row.focus+.row:before{display:none}
.tilei{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:var(--wa);color:var(--sf);flex:none;align-self:flex-start;margin-top:5px}.row:not(:has(.seg,.chips,.sws,.long,.msg)) .tilei{align-self:center;margin:0}
.seg{display:flex;background:var(--mut);border-radius:11px;padding:3px;margin-top:6px}.seg span{flex:1;text-align:center;font-weight:560;font-size:14px;line-height:34px;border-radius:9px;color:var(--mf)}.seg .on{background:var(--card);color:var(--fg);font-weight:640;box-shadow:0 1px 3px #0002}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:7px 0 2px}.chip{display:flex;align-items:center;gap:6px;height:38px;padding:0 13px;border-radius:11px;background:var(--mut);font-weight:560;font-size:14px}.chip .i{width:16px;height:16px}.chip.on{background:var(--so);color:var(--sf);box-shadow:inset 0 0 0 2px var(--br)}
.adds{display:flex;flex-wrap:wrap;gap:8px}.add{display:inline-flex;align-items:center;gap:7px;height:44px;padding:0 14px;border-radius:12px;font-weight:580;color:var(--sf);background:var(--so)}.add .i{width:16px;height:16px}
.sws{display:flex;justify-content:space-between;margin:8px 0 3px;max-width:290px}.sw{width:36px;height:36px;border-radius:50%;background:var(--s);display:grid;place-items:center;color:#fff}.sw.on{box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--s)}
.tag{font-size:12.5px;font-weight:600;padding:4px 9px;border-radius:8px;background:var(--so);color:var(--sf);white-space:nowrap}.tag.ok{background:#d9efe3;color:#0b5a35}.opt{font-size:13px;color:var(--mf)}
.sh{position:relative;display:grid;place-items:center;flex:none;width:36px;height:36px;color:#fff;font-weight:680}.sh svg{position:absolute;inset:0;fill:var(--br)}.sh span{position:relative}.sh.xl{width:72px;height:72px;font-size:22px}
.who{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:var(--so);color:var(--sf);font-weight:660;font-size:12px;flex:none}.who.b{background:#ffe0d3;color:#7a2d10}.who.c{background:#d5ecdf;color:#0f4d30}.who.xl{width:72px;height:72px;font-size:24px}
.saved{display:flex;align-items:center;gap:6px;color:var(--mf);font-weight:560;font-size:13.5px}.saved .i{width:16px;height:16px;color:#0b7a46}
.foot{display:flex;gap:10px}.foot .btn.pri,.foot .btn.danger,.sheet .foot .btn{flex:1}.foot.r{align-items:center}.foot.r .btn{flex:none}
.msg{display:flex;align-items:center;gap:6px;color:var(--bad);font-weight:560;font-size:13.5px;line-height:19px;margin-top:4px}.msg .i{width:15px;height:15px}.row.bad{background:var(--badw)}.row.bad .tilei{background:transparent;color:var(--bad)}.hero.bad .caret{background:var(--bad)}
.f{display:flex;flex-direction:column;gap:7px}.f label{font-weight:620}.in{height:52px;border-radius:13px;background:var(--card);box-shadow:inset 0 0 0 1px #868589;padding:0 14px;font-size:16px;display:flex;align-items:center;justify-content:space-between}.in.focus{box-shadow:inset 0 0 0 2px var(--br)}.in .i{color:var(--mf)}
.scrim{position:absolute;inset:0;background:rgb(16 20 18/.34)}.sheet{position:absolute;inset:auto 8px 8px;border-radius:30px;background:var(--card);padding:8px 16px 18px;display:flex;flex-direction:column;gap:12px}.grab{width:36px;height:4px;border-radius:4px;background:var(--mut);align-self:center}.sttl{display:flex;justify-content:space-between;align-items:center;min-height:40px}.sttl b{font-size:18px}.sheet p{color:var(--mf);margin-top:-12px}.sheet .card{margin:0 -4px}.pickr.sel{background:var(--so);color:var(--sf)}.pickr.sel .lb{color:var(--sf)}.pickr.sel+.row:before{display:none}
.area{background:var(--bg);border-radius:14px;padding:12px 14px;min-height:92px;box-shadow:inset 0 0 0 2px var(--br)}.addr{color:var(--sf);gap:20px;padding-left:21px}.addr b{flex:1;font-weight:600}
.desk{display:flex;gap:36px}.stage{background:var(--bg);border-radius:24px;padding:44px;box-shadow:0 24px 50px -30px #0006;min-height:640px;display:grid;place-items:center}.stage.violet{background:color-mix(in oklab,var(--bg),#000 34%)}.dlg{width:460px;background:var(--card);border-radius:22px;padding:18px 22px 22px;display:flex;flex-direction:column;gap:16px;box-shadow:0 20px 60px -14px #0007}.dlg .hero{padding:0}.top .x{color:var(--mf)}
.two{grid-template-columns:560px 330px;gap:32px;place-items:stretch}.col{display:flex;flex-direction:column;gap:18px}.col h1{font-size:28px;line-height:34px;letter-spacing:-.025em}.drop{margin-top:52px;height:430px;border-radius:20px;border:2px dashed #b9b4ae;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;color:var(--mf)}.drop b{color:var(--fg);font-size:16px}.drop .i{width:30px;height:30px;margin-bottom:8px}
`;
const boards: Record<string, string> = {
  "5-floating-button": act1 + act2 + act3 + act4,
  "6-compact-forms": f1 + f2 + f3 + f4,
  "7-form-types": t1 + t2 + t3 + t4,
};
await Bun.write(`${dir}/round-2.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Form design</title><style>${css}${css2}</style>${Object.entries(boards).map(([k, v]) => `<div class="board" id="b${k}">${v}</div>`).join("")}</html>`);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await b.newPage({ viewport: { width: 1900, height: 1000 }, deviceScaleFactor: 1.5 });
await p.goto(`file://${dir}/round-2.html`);
await p.evaluate(() => document.fonts.ready);
const cut = await p.evaluate(() => [...document.querySelectorAll(".sheet,.ln,.btn,.seg span,.secs span,.crumb,.calc")].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className}: ${e.textContent?.slice(0, 50)}`));
console.log("cut off:", cut);
console.log("empty icons:", await p.evaluate(() => [...document.querySelectorAll("svg.i")].filter((e) => !e.innerHTML).length));
for (const k of Object.keys(boards)) await p.locator(`#b${k}`).screenshot({ path: `${dir}/pictures/${k}.png` });
await b.close();
