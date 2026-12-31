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

// ---------- the New task screen, three ways
const box = (l: string, v: string, ic = "ChevronDown", cls = "") => `<div class="f"><label>${l}</label><div class="in ${cls}"><span>${v}</span>${ic ? i(ic) : ""}</div></div>`;
const A = phone({
  cap: "A. Original, tidied", sub: "Boxes, all one height", up: "Tasks", here: "New task",
  body: top("New task", btn("Create", "pri sm")) + box("Title", `Order the lamps${caret}`, "", "focus") + box("Project", "Rumah Lestari") + box("Priority", "Normal") + box("Due date", "Tomorrow", "CalendarDays") + box("Tag", "General"),
});
const B = phone({
  cap: "B. Rows only", sub: "Every field looks the same", up: "Tasks", here: "New task",
  body: top("New task", btn("Create", "pri sm")) + group([
    row({ icon: "Type", label: "Title", value: `Order the lamps${caret}`, cls: "focus" }),
    row({ icon: "FolderKanban", label: "Project", value: "Rumah Lestari", end: sort() }),
    row({ icon: "CalendarDays", label: "Due", value: "Tomorrow", end: sort() }),
    row({ icon: "Flag", label: "Priority", value: "Normal", end: sort() }),
    row({ icon: "Tag", label: "Tag", value: "General", end: sort() }),
    row({ icon: "AlignLeft", label: "Notes", value: '<span class="mut">Add a note</span>' }),
  ]),
});
const taskHero = (dark = false, pick = false) => phone({
  cap: "C. One big thing, then rows", sub: "Recommended", up: "Tasks", here: "New task", dark, pick,
  body: top("New task", btn("Create", "pri sm")) + `<div class="hero"><div class="lb">Title</div><div class="big">Order the lamps${caret}</div></div>` +
    group([
      row({ icon: "CalendarDays", label: "Due", body: seg(["Today", "Tomorrow", "Pick a date"], "Tomorrow") }),
      row({ icon: "Flag", label: "Priority", body: seg(["Low", "Normal", "High"], "Normal") }),
      row({ icon: "FolderKanban", label: "Project", value: "Rumah Lestari", end: sort() }),
      row({ lead: person("DL"), label: "For", value: "You", end: sort() }),
    ]) + `<div class="adds">${add("AlignLeft", "Notes")}${add("Tag", "Tag")}</div>`,
});

// ---------- the same idea on the other forms
const invoice = phone({
  cap: "Add invoice", sub: "Shows what it does to the budget", up: "Invoices", here: "Add invoice", hue: "honey",
  body: top("Add invoice", btn("Save", "pri sm")) +
    `<div class="hero"><div class="lb">Amount</div><div class="big num"><i>IDR</i> 12.500.000${caret}</div><div class="bud"><span style="width:62%"></span><span class="new" style="width:5.2%"></span></div><div class="hint">IDR 78.700.000 left of the budget after this</div></div>` +
    group([
      row({ icon: "Store", label: "Supplier", value: "Toko Bangunan Jaya", end: sort() }),
      row({ icon: "Shapes", label: "Category", body: seg(["Materials", "Labour"], "Materials") }),
      row({ icon: "CalendarDays", label: "Issued on", value: "Today, Dec 31", end: sort() }),
    ]) + `<div class="adds">${add("Camera", "Photo of the invoice")}${add("AlignLeft", "Note")}</div>`,
});
const project = phone({
  cap: "New project", sub: "Tile and colours change as you type", up: "All projects", here: "New project", hue: "blue",
  body: top("New project", btn("Create", "pri sm")) +
    `<div class="hero id">${tile("KS", "clover", "xl")}<div class="grow"><div class="lb">Name</div><div class="big">Kopi Senja${caret}</div></div></div>` +
    group([
      row({ icon: "Palette", label: "Colour", body: swatches("blue") }),
      row({ icon: "CalendarRange", label: "Dates", value: "Jan 5 to Mar 27, 2027", end: '<span class="tag">12 weeks</span>' }),
      row({ icon: "Wallet", label: "Budget", value: "IDR 240.000.000", end: '<span class="opt">Optional</span>' }),
    ]) + `<div class="adds">${add("AlignLeft", "Note")}</div>`,
});
const detail = phone({
  cap: "Task", sub: "Read it, tap a row to change it, it saves", up: "Today", here: "Task",
  body: top("Task", `<span class="saved">${i("Check")}Saved</span>`) + `<div class="hero"><div class="big">Send the venue deposit</div><div class="hint">In Rumah Lestari</div></div>` +
    group([
      row({ icon: "CalendarDays", label: "Due", value: "Sat, 7:15 AM", end: sort() }),
      row({ icon: "CircleDashed", label: "Stage", body: seg(["To do", "Doing", "Done"], "Doing") }),
      row({ icon: "Flag", label: "Priority", value: "High", end: sort() }),
      row({ lead: person("SW"), label: "For", value: "Sari Wulandari", end: sort() }),
      row({ icon: "AlignLeft", label: "Notes", value: '<span class="long">Ask Sari for the bank details before paying. The venue holds the date until Saturday.</span>' }),
    ]) + `<div class="foot">${btn("Mark done", "pri", "Check")}${btn("", "ghost sq", "Trash2")}</div>`,
});
const errors = phone({
  cap: "When something is wrong", sub: "Dark mode, says how to fix it", up: "Invoices", here: "Add invoice", hue: "honey", dark: true,
  body: top("Add invoice", btn("Save", "pri sm")) +
    `<div class="hero bad"><div class="lb">Amount</div><div class="big num"><i>IDR</i> 0${caret}</div><div class="msg">${i("CircleAlert")}Type an amount above 0</div></div>` +
    group([
      row({ icon: "Store", label: "Supplier", value: '<span class="mut">Pick or type a name</span>', end: sort(), cls: "bad", note: "Pick a supplier" }),
      row({ icon: "Shapes", label: "Category", body: seg(["Materials", "Labour"], "Labour") }),
      row({ icon: "CalendarDays", label: "Issued on", value: "Today, Dec 31", end: sort() }),
    ]),
});

// ---------- forms the app does not have
const pick = (lead: string, name: string, sub: string, on = false) => `<div class="row pickr ${on ? "sel" : ""}">${lead}<div class="grow"><div class="val">${name}</div><div class="lb">${sub}</div></div>${on ? i("Check") : ""}</div>`;
const back = top("Task") + `<div class="hero"><div class="big">Order the lamps</div></div>`;
const assign = phone({
  cap: "1. Give a task to someone", sub: "It was in the original", up: "Today", here: "Task", body: back,
  sheet: `<div class="sttl"><b>For</b>${i("X")}</div>` + `<div class="card flat">${pick(person("DL"), "You", "Project chair", true)}${pick(person("SW", "b"), "Sari Wulandari", "Officer")}${pick(person("RP", "c"), "Raka Pratama", "Member")}${pick(`<span class="tilei">${i("UserRoundX")}</span>`, "No one yet", "Anyone on the project can take it")}</div>`,
});
const reject = phone({
  cap: "2. Say why an invoice is rejected", sub: "Today it is a yes or no", up: "Money", here: "Invoices", hue: "honey",
  body: top("Invoices") + group([row({ icon: "Store", label: "IDR 12.400.000", value: "Toko Bangunan Jaya" })]),
  sheet: `<div class="sttl"><b>Reject this invoice?</b>${i("X")}</div><p>Toko Bangunan Jaya, IDR 12.400.000</p>${chips([["", "Wrong amount"], ["", "Already paid"], ["", "Not ours"], ["", "Other"]], "Wrong amount")}<div class="area"><div class="lb">Tell them more</div><div class="val">Quote says 11.400.000${caret}</div></div><div class="foot">${btn("Reject", "danger")}${btn("Keep it", "ghost")}</div>`,
});
const profile = phone({
  cap: "3. Change your name", sub: "Today you can only set it once", up: "Dewi Lestari", here: "Profile",
  body: top("Profile", btn("Save", "pri sm")) + `<div class="hero id"><span class="who xl">DL</span><div class="grow"><div class="lb">Name</div><div class="big">Dewi Lestari${caret}</div></div></div>` +
    group([row({ icon: "Mail", label: "Email", value: "dewi@example.com", end: '<span class="tag ok">Confirmed</span>' }), row({ icon: "KeyRound", label: "Password", value: "Set", end: i("ChevronRight", "end") })]),
});
const space = phone({
  cap: "4. Start a workspace", sub: "Today you only get the first one", up: "Spaces", here: "New workspace", hue: "blue",
  body: top("New workspace", btn("Create", "pri sm")) + `<div class="hero id">${tile("KS", "star", "xl")}<div class="grow"><div class="lb">Name</div><div class="big">Klinik Sehat${caret}</div></div></div>` +
    group([row({ icon: "Palette", label: "Colour", body: swatches("blue") })]) + group([pick(person("SW", "b"), "sari@example.com", "Officer"), `<div class="row addr">${i("Plus")}<b>Invite someone</b><span class="opt">Optional</span></div>`], "People"),
});

// ---------- desktop
const desk = `<div class="desk"><figure><figcaption><b>New task</b>Same rows in the dialog. Enter saves, Esc closes.</figcaption><div class="stage violet"><div class="dlg">${top("New task", i("X", "x"))}<div class="hero"><div class="lb">Title</div><div class="big">Order the lamps${caret}</div></div><div class="card flat">${row({ icon: "CalendarDays", label: "Due", body: seg(["Today", "Tomorrow", "Pick a date"], "Tomorrow") })}${row({ icon: "Flag", label: "Priority", body: seg(["Low", "Normal", "High"], "Normal") })}${row({ icon: "FolderKanban", label: "Project", value: "Rumah Lestari", end: sort() })}</div><div class="foot r">${add("AlignLeft", "Notes")}${add("Tag", "Tag")}<span class="grow"></span>${btn("Cancel", "ghost")}${btn("Create task")}</div></div></div></figure>
<figure class="wide"><figcaption><b>Add invoice</b>The form keeps a readable width. The spare space holds the photo, so you can type from it.</figcaption><div class="stage honey two"><div class="col"><h1>Add invoice</h1><div class="hero"><div class="lb">Amount</div><div class="big num"><i>IDR</i> 12.500.000${caret}</div><div class="bud"><span style="width:62%"></span><span class="new" style="width:5.2%"></span></div><div class="hint">IDR 78.700.000 left of the budget after this</div></div>${group([row({ icon: "Store", label: "Supplier", value: "Toko Bangunan Jaya", end: sort() }), row({ icon: "Shapes", label: "Category", body: seg(["Materials", "Labour"], "Materials") }), row({ icon: "CalendarDays", label: "Issued on", value: "Today, Dec 31", end: sort() })])}<div class="foot r">${add("AlignLeft", "Note")}<span class="grow"></span>${btn("Cancel", "ghost")}${btn("Save invoice")}</div></div><div class="drop">${i("ImagePlus")}<b>Drop the invoice here</b><span>or paste it, or choose a file</span></div></div></figure></div>`;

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
  "1-new-task": A + B + taskHero(false, true),
  "2-other-forms": invoice + project + detail + errors,
  "3-missing-forms": assign + reject + profile + space,
  "4-desktop": desk,
};
await Bun.write(`${dir}/index.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Form design</title><style>${css}</style>${Object.entries(boards).map(([k, v]) => `<div class="board" id="b${k}">${v}</div>`).join("")}</html>`);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await b.newPage({ viewport: { width: 1900, height: 1000 }, deviceScaleFactor: 1.5 });
await p.goto(`file://${dir}/index.html`);
await p.evaluate(() => document.fonts.ready);
const cut = await p.evaluate(() => [...document.querySelectorAll(".pg,.sheet,.dlg,.row,.btn,.chip")].filter((e) => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className}: ${e.textContent?.slice(0, 50)}`));
console.log("cut off:", cut);
console.log("empty icons:", await p.evaluate(() => [...document.querySelectorAll("svg.i")].filter((e) => !e.innerHTML).length));
for (const k of Object.keys(boards)) await p.locator(`#b${k}`).screenshot({ path: `${dir}/pictures/${k}.png` });
await b.close();
