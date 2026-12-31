// Throwaway design boards, round 3. Run: bun forms/round-3.ts <repo with node_modules>
const repo = process.argv[2] ?? `${process.env.HOME}/work/labs/ns-effect-ui`;
const lucide: Record<string, [string, Record<string, string>][]> = await import(`${repo}/packages/shared-app/node_modules/lucide`);
const { chromium } = await import(`${repo}/packages/verify/node_modules/playwright-core`);
const dir = import.meta.dir;
const i = (n: string, c = "") => `<svg class="i ${c}" viewBox="0 0 24 24">${(lucide[n] ?? []).map(([t, a]) => `<${t} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("")}</svg>`;
const flower = `M${Array.from({ length: 180 }, (_, t) => { const w = (t / 180) * 2 * Math.PI; const r = (48 * (1 + 0.1 * Math.cos(6 * w))) / 1.1; return `${(50 + r * Math.sin(w)).toFixed(1)} ${(50 - r * Math.cos(w)).toFixed(1)}`; }).join("L")}Z`;
const blob = (c: string, s = 26, on = false) => `<span class="blob ${on ? "on" : ""}"><svg width="${s}" height="${s}" viewBox="0 0 100 100"><path d="${flower}" fill="${c}"/></svg></span>`;
const caret = '<u class="caret"></u>';
const seg = (xs: string[], on: string) => `<div class="seg">${xs.map((x) => `<span class="${x === on ? "on" : ""}">${x}</span>`).join("")}</div>`;
const down = i("ChevronDown", "m");
const cal = i("CalendarDays", "m");
// one field: label above its value, always
const f = (label: string, value: string, end = "", cls = "", msg = "") => `<div class="f ${cls}"><div class="g"><label>${label}</label><div class="v">${value}</div>${msg ? `<p class="err">${i("CircleAlert")}${msg}</p>` : ""}</div>${end}</div>`;
const two = (a: string, b: string) => `<div class="two">${a}${b}</div>`;
const card = (...x: string[]) => `<div class="card">${x.join("")}</div>`;
const more = (t: string) => `<div class="more">${i("Plus")}${t}</div>`;
const opt = '<em>optional</em>';
const hint = (t: string) => `<span class="ph">${t}</span>`;
const hero = (label: string, v: string, sub = "", cls = "") => `<div class="hero ${cls}"><label>${label}</label><div class="big">${v}</div>${sub}</div>`;
const budget = `<div class="bud"><b style="width:62%"></b><b class="n" style="width:6%"></b></div><p class="sub">IDR 78.700.000 left after this</p>`;
interface P { cap: string; sub: string; up: string; here: string; body: string; hue?: string; dark?: boolean; act?: string; off?: boolean; kb?: boolean; pick?: boolean }
const keys = `<div class="kb">${["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((r) => `<div>${[...r].map((k) => `<s>${k}</s>`).join("")}</div>`).join("")}<div><s style="flex:5"> </s></div></div>`;
const phone = ({ cap, sub, up, here, body, hue = "", dark, act = "Save", off, kb, pick }: P) => `<figure><figcaption class="${pick ? "pick" : ""}"><b>${cap}</b>${sub}</figcaption><div class="ph1 ${hue} ${dark ? "dark" : ""} ${kb ? "typing" : ""}"><div class="page">${body}</div><div class="bar">${kb ? '<span class="grow"></span>' : `${i("CornerLeftUp")}<span>${up}</span><em>/</em><b class="grow">${here}</b>`}<span class="btn ${off ? "off" : ""}">${act}</span></div>${kb ? keys : ""}</div></figure>`;

// ---- three mixes of one form
const amount = `<i>IDR</i>12.500.000${caret}`;
const a1 = phone({ cap: "A. Big first, one quiet card", sub: "Your early idea, with labels above values", pick: true, hue: "honey", up: "Invoices", here: "Add invoice", body: hero("Amount", amount, budget) + card(f("Supplier", "Toko Bangunan Jaya", down), f("Category", seg(["Materials", "Labour"], "Materials")), f("Issued on", "Today, 31 Dec", cal)) + more("Add a note") });
const a2 = phone({ cap: "B. Big first, soft boxes", sub: "Every field is its own box", hue: "honey", up: "Invoices", here: "Add invoice", body: hero("Amount", amount, budget) + `<div class="boxes">${f("Supplier", "Toko Bangunan Jaya", down)}${two(f("Category", "Materials", down), f("Issued on", "31 Dec", cal))}${f(`Note ${opt}`, hint("Add a note"))}</div>` });
const chip = (ic: string, t: string, on = true) => `<span class="chip ${on ? "" : "no"}">${i(ic)}${t}</span>`;
const a3 = phone({ cap: "C. Big first, chips", sub: "Fastest, but labels disappear", hue: "honey", up: "Invoices", here: "Add invoice", body: hero("Amount", amount, budget) + `<div class="chips">${chip("Store", "Toko Bangunan Jaya")}${chip("Hammer", "Materials")}${chip("CalendarDays", "Today")}${chip("StickyNote", "Note", false)}</div>` });

// ---- A on the other forms
const b1 = phone({ cap: "New task", sub: "Type a title, the rest has good defaults", up: "Tasks", here: "New task", act: "Create", body: hero("Title", `Order the lamps${caret}`) + card(f("Due", seg(["Today", "Tomorrow", "Pick"], "Tomorrow")), f("Priority", seg(["Low", "Normal", "High"], "Normal")), two(f("Project", "Rumah Lestari", down), f("Tag", "General", down))) + more("Add notes") });
const hues = ["#1f5fa8", "#8a5a00", "#4a4bb5", "#8b3a78", "#4b5a6b", "#643b9a"];
const b2 = phone({ cap: "New project", sub: "The page takes the colour you pick", hue: "plum", up: "Projects", here: "New project", act: "Create", body: hero("Name", `Rumah Lestari${caret}`) + card(f("Colour", `<div class="hues">${hues.map((h, n) => blob(h, 28, n === 3)).join("")}</div>`), two(f("Start", "12 Jan 2027", cal), f(`End ${opt}`, hint("Pick a date"), cal)), f(`Budget ${opt}`, `<i>IDR</i> 240.000.000`)) + more("Add a note") });
const b3 = phone({ cap: "Task, after a change", sub: "Save lights up only when something changed", up: "All", here: "Task", body: hero("Title", "Send the venue deposit", '<p class="sub">Rumah Lestari · made by you</p>') + card(f("Stage", seg(["To do", "Doing", "Done"], "Doing")), f("Due", "Fri 2 Jan, 09.00", cal, "chg"), f("Priority", seg(["Low", "Normal", "High"], "High")), f(`Notes ${opt}`, "Ask for the receipt before noon.")) });
const b4 = phone({ cap: "Something is wrong", sub: "Said in words, inside the field", dark: true, hue: "honey", up: "Invoices", here: "Add invoice", body: hero("Amount", `<i>IDR</i>0`, `<p class="err">${i("CircleAlert")}Enter an amount above 0</p>`, "bad") + card(f("Supplier", hint("Pick or type a name"), down, "bad", "Pick a supplier"), f("Category", seg(["Materials", "Labour"], "Labour")), f("Issued on", "Today, 31 Dec", cal)) + more("Add a note") });
const b5 = phone({ cap: "While typing", sub: "The bar shrinks to just the button", up: "Tasks", here: "New task", act: "Create", kb: true, body: hero("Title", `Order the lamps${caret}`) + card(f("Due", seg(["Today", "Tomorrow", "Pick"], "Tomorrow")), f("Priority", seg(["Low", "Normal", "High"], "Normal"))) });

// ---- wider screens
const foot = (act: string) => `<div class="foot"><span class="btn ghost">Cancel</span><span class="btn">${act}</span></div>`;
const tab = `<figure><figcaption><b>Tablet: one centred column</b>Same order as the phone, pairs get more room</figcaption><div class="wide t plum"><div class="rail">${["House", "ListTodo", "ChartColumn", "FolderKanban", "Users"].map((x, n) => `<span class="${n === 3 ? "on" : ""}">${i(x)}</span>`).join("")}</div><div class="pane"><div class="col"><h1>New project</h1>${hero("Name", `Rumah Lestari${caret}`)}${card(f("Colour", `<div class="hues">${hues.map((h, n) => blob(h, 28, n === 3)).join("")}</div>`), two(f("Start", "12 Jan 2027", cal), f(`End ${opt}`, hint("Pick a date"), cal)), f(`Budget ${opt}`, "<i>IDR</i> 240.000.000"))}${more("Add a note")}${foot("Create")}</div></div></div></figure>`;
const ghost = Array.from({ length: 7 }, (_, n) => `<div class="gr"><s></s><q style="width:${[150, 190, 120, 170, 140, 200, 130][n]}px"></q></div>`).join("");
const side = `<div class="sb"><b>Dewi Lestari</b>${[["House", "Home"], ["ListTodo", "Tasks"], ["ChartColumn", "Charts"], ["FolderKanban", "Projects"], ["Users", "Members"]].map(([x, t], n) => `<span class="${n === 1 ? "on" : ""}">${i(x!)}${t}</span>`).join("")}</div>`;
const desk = `<figure><figcaption><b>Desktop: short form in a dialog</b>Two columns only for short pairs</figcaption><div class="wide d">${side}<div class="pane"><div class="col w"><h1>Tasks</h1>${card(ghost)}</div><div class="scrim"></div><div class="dlg"><div class="dh"><b>New task</b>${i("X")}</div>${hero("Title", `Order the lamps${caret}`)}${card(two(f("Due", seg(["Today", "Tomorrow", "Pick"], "Tomorrow")), f("Priority", seg(["Low", "Normal", "High"], "Normal"))), two(f("Project", "Rumah Lestari", down), f("Tag", "General", down)))}${more("Add notes")}${foot("Create")}</div></div></div></figure>`;

const css = `@font-face{font-family:Inter;src:url(inter.woff2);font-weight:100 900}
*{box-sizing:border-box;margin:0}body{font:400 15px/20px Inter,sans-serif;background:#cfced4;width:max-content}
.board{display:flex;gap:28px;padding:28px;width:max-content;background:#cfced4}
figure{display:flex;flex-direction:column;gap:12px}figcaption{color:#444249;font-size:14px;line-height:20px;padding-left:4px}figcaption b{display:block;color:#19181b;font-size:17px;line-height:24px}figcaption.pick b:after{content:"my pick";margin-left:8px;font-size:12px;font-weight:600;background:#643b9a;color:#fff;padding:3px 9px;border-radius:9px}
.ph1,.wide{--bg:#f5f5f7;--card:#fff;--fg:#19181b;--mf:#5d5b61;--line:#e4e3e7;--track:#eeedf1;--frame:#eae9ed;--b:#643b9a;--onb:#fff;--soft:#e7ddfb;--ons:#512e81;--bad:#b3261e;background:var(--bg);color:var(--fg)}
.honey{--bg:#f8f5ef;--b:#7a5200;--soft:#f7e3bd;--ons:#5a3c00;--frame:#efe9de;--track:#f3eee4;--line:#ebe4d6}
.plum{--bg:#f8f4f7;--b:#8b3a78;--soft:#f6d9ec;--ons:#6c2a5d;--frame:#efe7ed;--track:#f3ecf1;--line:#ebe2e8}
.dark{--bg:#171513;--card:#24211e;--fg:#f1eee9;--mf:#bdb6ab;--line:#363029;--track:#322d27;--frame:#0e0c0a;--b:#f0c069;--onb:#2f1f00;--soft:#4b3612;--ons:#fbdc9e;--bad:#ffb4ab}
.ph1{width:390px;height:744px;border-radius:40px;overflow:hidden;position:relative;box-shadow:0 18px 50px -18px #0006}
.page{padding:52px 16px 0;display:flex;flex-direction:column;gap:18px}
.i{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}.m{color:var(--mf)}
label{display:block;font-size:12.5px;line-height:16px;font-weight:500;color:var(--mf)}label em{font-style:normal;font-weight:400;opacity:.85}label em:before{content:"("}label em:after{content:")"}
.hero{padding:0 8px}.big{font-size:32px;line-height:40px;font-weight:700;letter-spacing:-.025em;margin-top:4px;font-variant-numeric:tabular-nums}.big i{font-style:normal;font-size:18px;font-weight:600;color:var(--mf);margin-right:8px;letter-spacing:0}
.caret{display:inline-block;width:2.5px;height:.95em;background:var(--b);vertical-align:-.12em;margin-left:3px;border-radius:2px}
.sub{font-size:13px;line-height:18px;color:var(--mf);margin-top:8px}.bud{height:8px;border-radius:9px;background:var(--track);margin-top:12px;display:flex;gap:2px;overflow:hidden}.bud b{background:color-mix(in oklab,var(--b) 38%,var(--track));border-radius:9px}.bud .n{background:var(--b)}
.card{background:var(--card);border-radius:20px;overflow:hidden}.card>*+*{border-top:1px solid var(--line)}
.f{display:flex;align-items:center;gap:10px;padding:10px 14px 11px;min-height:58px}.f .g{flex:1;min-width:0}.v{font-size:16px;line-height:22px;font-weight:600;margin-top:2px;white-space:nowrap}.v>i{font-style:normal;font-weight:500;color:var(--mf);font-size:14px}.ph{font-weight:400;color:var(--mf)}
.two{display:grid;grid-template-columns:1fr 1fr}.two>*+*{border-left:1px solid var(--line)}
.seg{display:flex;background:var(--track);border-radius:12px;padding:3px;margin-top:5px}.seg span{flex:1;text-align:center;font-size:14px;line-height:20px;font-weight:500;padding:7px 4px;border-radius:9px;color:var(--mf)}.seg .on{background:var(--soft);color:var(--ons);font-weight:650}
.more{display:inline-flex;align-self:flex-start;align-items:center;gap:7px;font-weight:600;font-size:14px;color:var(--b);padding:2px 8px}.more .i{width:16px;height:16px}
.err{display:flex;gap:6px;align-items:center;color:var(--bad);font-size:13px;line-height:18px;font-weight:500;margin-top:5px}.err .i{width:15px;height:15px}.hero.bad .big{color:var(--bad)}.f.bad{box-shadow:inset 3px 0 0 var(--bad)}.f.chg label:after{content:"changed";margin-left:7px;color:var(--ons);background:var(--soft);padding:1px 7px;border-radius:6px;font-size:11px}
.bar{position:absolute;left:0;right:0;bottom:0;height:64px;padding:0 10px 6px 20px;display:flex;align-items:center;gap:8px;font-size:13.5px;color:var(--mf);background:linear-gradient(to top,var(--frame) 60%,transparent)}.bar b{color:var(--fg);font-size:14px}.bar em{font-style:normal;opacity:.6}.grow{flex:1}
.btn{background:var(--b);color:var(--onb);font-weight:650;font-size:15px;line-height:20px;padding:12px 22px;border-radius:26px;corner-shape:squircle}.btn.ghost{background:none;color:var(--fg);padding:12px 14px}
.typing .bar{bottom:226px;height:58px}.kb{position:absolute;left:0;right:0;bottom:0;height:226px;background:#d3d2d9;padding:10px 4px;display:flex;flex-direction:column;gap:10px}.kb div{display:flex;gap:6px;justify-content:center}.kb s{text-decoration:none;flex:0 1 33px;height:41px;background:#fff;border-radius:6px;display:grid;place-items:center;font-size:19px}
.boxes{display:flex;flex-direction:column;gap:10px}.boxes .two{gap:10px}.boxes .two>*+*{border:0}.boxes .f{background:var(--card);border-radius:14px;box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--fg) 24%,transparent)}
.chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 4px}.chip{display:inline-flex;gap:7px;align-items:center;background:var(--soft);color:var(--ons);font-weight:600;font-size:14px;padding:11px 14px;border-radius:14px}.chip .i{width:16px;height:16px}.chip.no{background:none;box-shadow:inset 0 0 0 1px var(--line);color:var(--mf)}
.hues{display:flex;gap:6px;margin:4px -4px 0}.blob{padding:5px;border-radius:12px;line-height:0}.blob.on{background:var(--soft)}
.wide{border-radius:22px;overflow:hidden;display:flex;box-shadow:0 18px 50px -18px #0006;background:var(--frame)}.wide.t{width:760px;height:744px}.wide.d{width:1130px;height:744px}
.pane{flex:1;background:var(--bg);margin:8px 8px 8px 0;border-radius:16px;position:relative;overflow:hidden;display:flex;justify-content:center;padding:36px 24px}.col{width:560px;display:flex;flex-direction:column;gap:20px}.col.w{width:720px}h1{font-size:15px;line-height:20px;font-weight:650;color:var(--mf);padding:0 8px}.col.w h1{font-size:28px;line-height:34px;color:var(--fg);letter-spacing:-.025em;padding:0}
.rail{width:64px;padding:20px 10px;display:flex;flex-direction:column;gap:6px;color:var(--mf)}.rail span{height:44px;display:grid;place-items:center;border-radius:12px}.rail .on,.sb .on{background:var(--soft);color:var(--ons)}
.sb{width:220px;padding:22px 12px;display:flex;flex-direction:column;gap:4px;font-size:14px;font-weight:500;color:var(--mf)}.sb b{color:var(--fg);padding:0 10px 12px}.sb span{display:flex;gap:10px;align-items:center;padding:10px;border-radius:11px}
.foot{display:flex;justify-content:flex-end;gap:6px}.scrim{position:absolute;inset:0;background:#10141857}.dlg{position:absolute;top:92px;width:560px;background:var(--bg);border-radius:26px;padding:20px;display:flex;flex-direction:column;gap:18px;box-shadow:0 24px 60px -20px #0007}.dh{display:flex;justify-content:space-between;color:var(--mf);font-size:15px;padding:0 8px}
.gr{display:flex;gap:14px;align-items:center;padding:19px 16px}.gr s{width:20px;height:20px;border-radius:7px;border:1.5px solid var(--mf);opacity:.5}.gr q{height:10px;border-radius:5px;background:var(--line);quotes:none}`;
const boards: Record<string, string> = { "8-three-mixes": a1 + a2 + a3, "9-pick-on-every-form": b1 + b2 + b3 + b4 + b5, "10-tablet-desktop": tab + desk };
await Bun.write(`${dir}/round-3.html`, `<!doctype html><html lang="en"><meta charset="utf-8"><title>Form design round 3</title><style>${css}</style>${Object.entries(boards).map(([k, v]) => `<div class="board" id="b${k}">${v}</div>`).join("")}</html>`);
const b = await chromium.launch({ executablePath: "/usr/bin/chromium" });
const p = await b.newPage({ viewport: { width: 2200, height: 1000 }, deviceScaleFactor: 1.5 });
await p.goto(`file://${dir}/round-3.html`);
await p.evaluate(() => document.fonts.ready);
console.log("cut off", await p.evaluate(() => [...document.querySelectorAll(".f,.btn,.seg span,.big,.v,.dlg,.col")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className}: ${e.textContent?.slice(0, 40)}`)));
console.log("empty icons", await p.evaluate(() => [...document.querySelectorAll("svg.i")].filter((e) => !e.innerHTML).length));
for (const k of Object.keys(boards)) await p.locator(`#b${k}`).screenshot({ path: `${dir}/pictures/${k}.png` });
await b.close();
