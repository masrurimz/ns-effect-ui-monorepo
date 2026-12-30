const $ = (s) => document.querySelector(s);
const i = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const q = new URLSearchParams(location.search), SHOT = q.has("shot");
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches || SHOT;
const LOOK = q.get("look") !== "bold";
const APPS = { acme: ["Acme", 0, "petals"], clinic: ["Klinik Sehat", 2, "ring"], shop: ["Toko Kita", 6, "bars"], plain: ["Ledger", 7, "none"] };
const [APP, HUE, ART] = APPS[q.get("app")] || APPS.acme;

// ---- colour and shape: one curated list, so every pick passes contrast and none looks like the red of Delete
const COLOURS = [["Green", 155, .11], ["Teal", 195, .08], ["Blue", 245, .13], ["Indigo", 275, .15], ["Violet", 300, .15], ["Plum", 335, .14], ["Honey", 75, .095], ["Slate", 255, .025]];
const SHAPES = [[6, .1], [4, .13], [8, .065], [3, .07], [12, .04], [5, .1]];
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return (h ^ (h >>> 15)) >>> 0; };
const outline = (k, R = 48) => { if (k === "o") return "M50 2A48 48 0 1 1 49.9 2Z"; if (k === "sq") return "M32 2H68A30 30 0 0 1 98 32V68A30 30 0 0 1 68 98H32A30 30 0 0 1 2 68V32A30 30 0 0 1 32 2Z"; const [n, a] = SHAPES[k % SHAPES.length]; return "M" + Array.from({ length: 180 }, (_, t) => { const w = (t / 180) * 2 * Math.PI, r = R * (1 + a * Math.cos(n * w)) / (1 + a); return `${(50 + r * Math.sin(w)).toFixed(1)} ${(50 - r * Math.cos(w)).toFixed(1)}`; }).join("L") + "Z"; };
const tint = (k) => `--h:${COLOURS[k][1]};--c:${COLOURS[k][2]}`;
const shape = (o, cls = "", vt = "") => `<span class="sh tint ${cls}" style="${tint(o.colour)}${vt ? `;view-transition-name:${vt}` : ""}" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="${outline(LOOK ? (/\bme\b/.test(cls) ? "o" : o.shape) : o.shape)}"/></svg><span>${o.ini}</span></span>`;
const ini = (n) => n.split(/[ .@]/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const who = (name, key = name) => ({ ini: ini(name), colour: hash(key) % COLOURS.length, shape: hash(key + "s") % SHAPES.length });
const petals = (n, full, size = 1) => Array.from({ length: n }, (_, k) => { const sp = 360 / n, rx = Math.min(24, 118 / n) * size; return `<g style="transform:rotate(${k * sp}deg)"><ellipse class="${k < full ? "p1 full" : "p0"}" cx="0" cy="-30" rx="${rx}" ry="21"/></g>`; }).join("");

// six parts that fill as the code is typed. The app picks the drawing, the behaviour is shared.
const art = (full) => ART === "petals" ? petals(6, full) : Array.from({ length: 6 }, (_, k) => { const c = k < full ? "p1 full" : "p0"; if (ART === "bars") return `<rect class="${c}" x="${-47 + k * 16}" y="${26 - [22, 34, 28, 46, 40, 58][k]}" width="13" height="${[22, 34, 28, 46, 40, 58][k]}" rx="3.5"/>`; if (ART === "none") return ""; const a = (d) => { const t = (d * Math.PI) / 180; return `${(40 * Math.sin(t)).toFixed(2)} ${(-40 * Math.cos(t)).toFixed(2)}`; }; return `<path class="${c}" d="M${a(k * 60 + 11)}A40 40 0 0 1 ${a(k * 60 + 49)}"/>`; }).join("");
let stored = ""; try { stored = localStorage.side || ""; } catch {}
const S = {
  closed: q.has("side") ? q.get("side") === "closed" : stored === "closed", over: q.has("over"),
  in: q.get("in") !== "0", email: q.get("email") || "", code: q.get("code") || "", err: q.get("err") || "", open: q.get("open") || "", undo: null, dense: false, sent: "", ws: 0, want: "", find: "", at: 0, bloom: false,
  tog: {}, spaces: [{ name: "Studio Ruang", role: "Chair", ini: "SR", colour: +(q.get("colour") ?? 0), shape: 0 }, { name: "Warga RT 05", role: "Member", ini: "RT", colour: 2, shape: 3 }],
  tasks: [["Send the venue deposit", "High · Events", "Overdue", "Sat, 7:15 AM"], ["Draft the invoice for Studio Ruang", "Finance", "Today", "3:00 PM"], ["Call the plumber", "Home", "Today", "5:00 PM"], ["Water the plants", "Home", "Today", "8:00 AM", 1], ["Confirm the caterer", "Events", "Today", "9:00 AM", 1], ["Book train tickets to Bandung", "Travel", "Upcoming", "Tomorrow"], ["Review the March budget with Sari before the board meeting", "Low · Finance", "Upcoming", "Jan 2"], ["Read the lease", "General", "No date", ""]].map((t, id) => ({ id, t: t[0], m: t[1], g: t[2], d: t[3], done: !!t[4] })),
};
const ME = { name: "Dewi Lestari", email: "dewi@studioruang.id", ...who("Dewi Lestari", "dewi@studioruang.id") };
const openIn = (...g) => S.tasks.filter((t) => !t.done && g.includes(t.g));

// ---- one tree of spaces. A space owns its menu. Sidebar, rail, bar, page strip, phone menu and search all read it.
const V = (id, label, icon, x = {}) => ({ id, label, icon, views: [], ...x });
const PROJ = [{ id: "lestari", name: "Rumah Lestari", note: "House renovation", ini: "RL", colour: 5, shape: 1, left: "15 days", pct: 62, next: "Tile delivery, Jan 5" }, { id: "senja", name: "Kopi Senja", note: "Café fit-out", ini: "KS", colour: 6, shape: 2, left: "Today", pct: 90, next: "Handover, 4:00 PM" }];
const wsMenu = (k) => [
  { label: "", items: [V("home", "Home", "House"), V("tasks", "Tasks", "ListChecks", { act: ["New", "New task", "Plus", "new"], n: () => openIn("Overdue", "Today", "Upcoming", "No date").length, views: [V("today", "Today", "Sun"), V("upcoming", "Upcoming", "CalendarDays"), V("all", "All", "Layers"), V("done", "Done", "CircleCheck")] }), V("charts", "Charts", "ChartColumn", { views: [V("bars", "Bars", "ChartColumn"), V("lines", "Lines", "ChartLine"), V("shares", "Shares", "ChartPie")] })] },
  ...(k ? [] : [{ label: "Projects", items: [V("projects", "Projects", "FolderKanban", { kids: 1 })] }]),
  { label: "Manage", items: [V("members", "Members", "UsersRound", { act: ["Invite", "Invite someone", "UserPlus", "members/invites"], hot: 1, views: [V("people", "People", "UsersRound"), V("invites", "Invites", "Mail", { hot: 1 })] }), V("settings", "Settings", "SlidersHorizontal", { menu: 1 })] },
];
const projMenu = [
  { label: "", items: [V("overview", "Overview", "LayoutDashboard"), V("plan", "Plan", "SquareKanban", { views: [V("board", "Board", "SquareKanban"), V("timeline", "Timeline", "ChartGantt")] }), V("money", "Money", "Wallet", { hot: 1, views: [V("summary", "Summary", "Wallet"), V("invoices", "Invoices", "ReceiptText", { hot: 1 }), V("reports", "Reports", "ChartColumn", { views: [V("monthly", "Monthly", "CalendarDays"), V("suppliers", "Suppliers", "Store")] })] })] },
  { label: "Shared", items: [V("team", "Team", "UsersRound"), V("files", "Files", "Files", { menu: 1, soon: 1 })] },
];
const accMenu = [
  { label: "", items: [V("profile", "Profile", "CircleUserRound", { warn: 1 }), V("security", "Security", "ShieldCheck", { views: [V("signin", "Sign-in", "KeyRound"), V("devices", "Devices", "MonitorSmartphone")] }), V("alerts", "Alerts", "Bell"), V("workspaces", "Spaces", "Layers")] },
  { label: "On this device", items: [V("look", "Look", "Palette")] },
];
const mk = (o) => ({ ...o, nav: o.groups.flatMap((x) => x.items) });
const wsSpace = () => mk({ key: "ws" + S.ws, kind: "Workspace", base: "", name: ws().name, tile: ws(), depth: 0, groups: wsMenu(S.ws) });
const projSpace = (id) => { const x = PROJ.find((y) => y.id === id) || PROJ[0]; return mk({ key: x.id, kind: "Project", base: `p/${x.id}/`, name: x.name, tile: x, depth: 1, parent: wsSpace(), up: "projects", groups: projMenu, pr: x }); };
const accSpace = () => mk({ key: "account", kind: "Your account", base: "account/", name: ME.name, tile: { ...ME, colour: 7, me: 1 }, depth: 1, parent: wsSpace(), up: "home", groups: accMenu });
const AUTH = ["sign-in", "code", "password", "name", "invite"];
const raw = () => location.hash.replace(/^#\/?/, "") || "home";
const at = (r = raw()) => {
  const [p, id] = r.split("~"); let s = p.split("/"), sp;
  if (s[0] === "p") { sp = projSpace(s[1]); s = s.slice(2); } else if (s[0] === "account") { sp = accSpace(); s = s.slice(1); } else { sp = wsSpace(); if (s[0] === "new") s = ["tasks"]; }
  const pick = (l, x) => l.find((n) => n.id === x) || l[0] || null, sec = pick(sp.nav, s[0]), view = pick(sec.views, s[1]), sub = view && pick(view.views, s[2]);
  return { sp, sec, view, sub, rec: id === undefined ? null : S.tasks[+id] || null, path: sp.base + [sec, view, sub].filter(Boolean).map((n) => n.id).join("/") };
};
// where you are, one level at a time: the pages beside this one, the way up, and the name of the place. The phone bar and the page strip both draw this.
const level = () => {
  const { sp, sec, view, sub, rec, path } = at(), b = sp.base, of = (l, pre, cur) => l.filter((n) => !n.menu).map((n) => ({ ...n, to: pre + n.id, cur: n === cur }));
  const l = sub ? { d: 3, items: of(view.views, `${b}${sec.id}/${view.id}/`, sub), up: [sec.label, b + sec.id], name: view.label } : view ? { d: 2, items: of(sec.views, `${b}${sec.id}/`, view), up: [sp.name, b + sp.nav[0].id], name: sec.label, act: sec.act } : { d: 1, items: of(sp.nav, b, sec), up: sp.parent ? [sp.parent.name, sp.up] : null, name: sec.menu ? sec.label : sp.name, tile: sec.menu ? null : sp.tile };
  if (rec) Object.assign(l, { up: [(view || sec).label, path], name: "Task", tile: null, act: null });
  return { ...l, key: sp.key + "/" + (l.d > 1 ? sec.id : "") + (l.d > 2 ? "/" + view.id : ""), depth: sp.depth * 3 + l.d };
};
const go = (r) => { S.open = ""; S.over = false; S.err = ""; S.find = ""; const to = [...AUTH, "new", "loading"].includes(r) ? r : at(r).path + (r.includes("~") ? "~" + r.split("~")[1] : ""); if (raw() === to) render(); else location.hash = "/" + to; };
const desk = () => innerWidth >= 600;
// bar under 600. Above it the sidebar is open, or a rail of icons. On a tablet or a phone on its side, opening it floats it over the page.
const roomy = () => innerWidth >= 1024 && innerHeight >= 480;
const nav = () => !desk() ? "bar" : roomy() ? (S.closed ? "rail" : "open") : S.over ? "over" : "rail";
// collapsed sidebar: how it shows a page that sits deeper than the top menu. A short window has no room, so there the page strip stays.
const RAIL = q.get("rail") || "marks", deepRail = () => nav() === "rail" && innerHeight >= 480 && RAIL !== "strip" ? RAIL : "";
const toggleSide = () => { if (roomy()) { S.closed = !S.closed; try { localStorage.side = S.closed ? "closed" : "open"; } catch {} } else S.over = !S.over; S.focus = '[data-a="side"]'; render(); };
const UA = navigator.userAgent, OS = q.get("os") || (/Android/.test(UA) ? "android" : /iPhone|iPad|Mac/.test(UA) ? "apple" : /Windows/.test(UA) ? "windows" : "linux");

// ---- pages
const ws = () => S.spaces[S.ws];
const head = (title, sub, right = "") => { const { sec, view, sub: s } = at(), eb = s ? `${sec.label} · ${view.label}` : view && sec.label !== title ? sec.label : ""; return `<header class="top"><div class="grow">${eb ? `<p class="eb desk">${eb}</p>` : ""}<h1>${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ""}</div>${right}</header>`; };
const R = (lead, t, s, tr = "", a = "") => `<${a ? `button data-a="${a}"` : "div"} class="row">${lead}<span class="grow"><b class="trunc">${t}</b>${s ? `<small class="trunc">${s}</small>` : ""}</span>${tr}</${a ? "button" : "div"}>`;
const SEC = (h, n, inner) => `<section class="sec"><h2>${h}${n === "" ? "" : `<span class="num">${n}</span>`}</h2>${inner}</section>`;
const CARD = (...r) => `<div class="card">${r.join("")}</div>`, STK = (...r) => `<div class="stk">${r.join("")}</div>`;
const bdg = (t, c = "") => `<span class="bdg num ${c}">${t}</span>`, ico = (n) => `<span class="li-i">${i(n)}</span>`;
const kid = (x) => R(shape(x), x.name, x.note, bdg(x.left, x.left === "Today" ? "today" : ""), `go:p/${x.id}/overview`);
const taskRow = (t) => `<div class="row tk ${t.done ? "done" : ""}"><button class="ck" role="checkbox" aria-checked="${t.done}" aria-label="${t.t}" data-a="done:${t.id}"><svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${outline(LOOK && !t.done ? "o" : ws().shape)}"/></svg>${t.done ? i("Check") : ""}</button><button class="op" data-a="go:${at().sec.id === "tasks" ? at().path : "tasks/all"}~${t.id}" ${at().rec === t ? 'aria-current="true"' : ""}><span class="grow"><b>${t.t}</b><small>${t.m}</small></span><span class="due num ${t.g === "Overdue" && !t.done ? "late" : ""}">${t.d}</span></button></div>`;
const group = (g, l) => l.length ? `<section class="sec"><h2 class="${g === "Overdue" ? "late" : ""}">${g}<span class="num">${l.length}</span></h2><div class="card">${l.map(taskRow).join("")}</div></section>` : "";
const empty = (t, s) => `<div class="card" style="padding:36px 24px;text-align:center"><b style="font-size:16px">${t}</b><p class="muted" style="margin-top:4px">${s}</p></div>`;
const day = () => { const l = S.tasks.filter((t) => t.g === "Today" || t.g === "Overdue"), d = l.filter((t) => t.done).length; return [d, l.length]; };
const hero = () => { const [d, n] = day(), left = n - d; return `<section class="hero" style="--p:${Math.round((d / n) * 100)}%"><svg viewBox="-55 -55 110 110" role="img" aria-label="${d} of ${n} done today">${petals(n, d)}</svg><div><b>${left ? `${left} left for today` : "Today is done"}</b><p>${d} of ${n} done. Each petal is one task.</p></div></section>`; };
const chart = (t, s, svg, leg) => `<section class="card ch"><h2>${t}</h2><p class="muted">${s}</p>${svg}<div class="leg">${leg.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div></section>`;
const D = [[186, 80], [305, 200], [237, 120], [73, 190], [209, 130], [214, 140]], M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], DM = [["var(--brand)", "Desktop"], ["var(--c2)", "Mobile"]];
const grid = (inner) => `<svg viewBox="0 0 420 206" role="img" aria-label="Desktop and mobile visitors by month">${[0, 200, 400, 600].map((v) => `<path d="M34 ${180 - v * .28}H416" stroke="var(--line)"/><text x="28" y="${184 - v * .28}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`).join("")}${M.map((m, k) => `<text x="${65 + k * 63}" y="198" text-anchor="middle" font-size="11" fill="var(--muted)">${m}</text>`).join("")}${inner}</svg>`;
const arc = (R, w, from, to, c) => { const p = (a) => `${(105 + R * Math.sin(a * 6.2832)).toFixed(1)} ${(103 - R * Math.cos(a * 6.2832)).toFixed(1)}`; return `<path d="M${p(from)}A${R} ${R} 0 ${to - from > .5 ? 1 : 0} 1 ${p(to)}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="butt"/>`; };
const pages = {
  home: () => `<div class="body">${head("Good morning, Dewi", "Wednesday, December 30")}
<div class="cols"><div class="stack" style="display:flex;flex-direction:column;gap:22px"><div class="phone">${hero()}</div>${group("Overdue", openIn("Overdue"))}${group("Today", S.tasks.filter((t) => t.g === "Today"))}</div>
<aside class="stack" style="display:flex;flex-direction:column;gap:22px"><div class="desk">${hero()}</div>${SEC(`In ${ws().name}`, "", CARD(...(S.ws ? [] : PROJ.map(kid)), R(`<span style="display:flex">${["Sari Wulandari", "Bima Pratama"].map((n, k) => `<span style="margin-left:${k ? -10 : 0}px">${shape(who(n), "me sm")}</span>`).join("")}</span>`, "1 invite waiting", "3 people so far", i("ChevronRight"), "go:members/invites")))}</aside></div></div>`,
  tasks(v) {
    const add = `<button class="btn pri desk" data-a="go:new">${i("Plus")}New task</button>`, all = ["Overdue", "Today", "Upcoming", "No date"];
    const b = { today: () => group("Overdue", openIn("Overdue")) + group("Today", openIn("Today")) || empty("Nothing due today", "Upcoming has what is next."), upcoming: () => group("Upcoming", openIn("Upcoming")) || empty("Nothing planned", "Give a task a date and it shows here."), all: () => all.map((g) => group(g, openIn(g))).join("") || empty("No open tasks", "Add one to get started."), done: () => group("Done", S.tasks.filter((t) => t.done)) || empty("Nothing done yet", "Finished tasks land here.") }[v]();
    return `<div class="body narrow ${S.dense ? "dense" : ""}">${head(v === "today" ? "Today" : v === "all" ? "All tasks" : v === "done" ? "Done" : "Upcoming", "", add)}<div class="stack" style="display:flex;flex-direction:column;gap:22px;max-width:720px">${b}</div></div>`;
  },
  charts(v) {
    const bars = (st) => grid(D.map(([a, b], k) => { const x = 46 + k * 63; return st ? `<rect x="${x}" y="${180 - a * .28}" width="38" height="${a * .28}" fill="var(--brand)"/><rect x="${x}" y="${178 - (a + b) * .28}" width="38" height="${b * .28}" rx="4" fill="var(--c2)"/>` : `<rect x="${x}" y="${180 - a * .28}" width="18" height="${a * .28}" rx="4" fill="var(--brand)"/><rect x="${x + 20}" y="${180 - b * .28}" width="18" height="${b * .28}" rx="4" fill="var(--c2)"/>`; }).join(""));
    const ln = (s) => D.map((d, k) => `${65 + k * 63} ${180 - d[s] * .28}`).join("L");
    const b = { bars: () => chart("Stacked bar", "Visitors by month", bars(1), DM) + chart("Grouped bar", "Visitors by month", bars(0), DM), lines: () => chart("Line with dots", "Visitors by month", grid([0, 1].map((s) => `<path d="M${ln(s)}" fill="none" stroke="${DM[s][0]}" stroke-width="2.5" stroke-linejoin="round"/>${D.map((d, k) => `<circle cx="${65 + k * 63}" cy="${180 - d[s] * .28}" r="4" fill="${DM[s][0]}" stroke="var(--card)" stroke-width="2"/>`).join("")}`).join("")), DM) + chart("Area", "Desktop visitors by month", grid(`<path d="M65 180L${ln(0)}L380 180Z" fill="var(--tone)"/><path d="M${ln(0)}" fill="none" stroke="var(--brand)" stroke-width="2.5"/>`), DM.slice(0, 1)), shares: () => chart("Donut", "Visitors by browser", `<svg viewBox="-105 0 420 206" role="img" aria-label="Chrome 45%, Safari 32%, other 23%">${arc(72, 30, 0, .445, "var(--brand)")}${arc(72, 30, .455, .765, "var(--c2)")}${arc(72, 30, .775, .99, "var(--field)")}</svg>`, [["var(--brand)", "Chrome 45%"], ["var(--c2)", "Safari 32%"], ["var(--field)", "Other 23%"]]) + chart("Radial", "Share of the goal reached", `<svg viewBox="-105 0 420 206" role="img" aria-label="Desktop 78%, mobile 54%">${arc(80, 16, 0, .999, "var(--tone)")}${arc(80, 16, 0, .78, "var(--brand)")}${arc(56, 16, 0, .999, "var(--tone)")}${arc(56, 16, 0, .54, "var(--c2)")}</svg>`, [["var(--brand)", "Desktop 78%"], ["var(--c2)", "Mobile 54%"]]) }[v]();
    return `<div class="body">${head({ bars: "Bars", lines: "Lines", shares: "Shares" }[v], "Sample data")}<div class="cols even stack">${b}</div></div>`;
  },
  members: (v) => `<div class="body narrow">${v === "people" ? head("People", "3 in this workspace", `<button class="btn pri desk" data-a="go:members/invites">${i("UserPlus")}Invite</button>`) + `<div class="card" style="max-width:720px">${[["Dewi Lestari", "dewi@studioruang.id", "Chair"], ["Sari Wulandari", "sari@studioruang.id", "Manager"], ["Bima Pratama", "bima@studioruang.id", "Member"]].map(([n, e, r]) => `<div class="row">${shape(n === ME.name ? ME : who(n), "me")}<div class="grow"><b>${n}</b><small class="trunc">${e}</small></div><span class="muted">${r}</span></div>`).join("")}</div>` : head("Invites", "1 waiting") + `<div class="stack" style="display:flex;flex-direction:column;gap:22px;max-width:560px"><form class="card" style="padding:20px;display:flex;flex-direction:column;gap:14px" data-f="invite"><div class="f"><label for="ie">Email</label><div class="in"><input id="ie" type="email" placeholder="person@example.com"></div></div><div class="f"><span class="lb">Role</span><button type="button" class="in" style="justify-content:space-between">Member ${i("ChevronDown")}</button></div><button class="btn pri full">Send invite</button></form><section class="sec"><h2>Waiting<span>1</span></h2><div class="card"><div class="row">${shape(who("raka@example.com"), "me")}<div class="grow"><b class="trunc">raka@example.com</b><small>Member</small></div><button class="btn">Revoke</button></div></div></section></div>`}</div>`,
  settings: () => `<div class="body narrow"><div class="stk">${head("Settings", "") + `<section class="sec"><h2 id="cl">Colour of ${ws().name}</h2><div class="card"><div class="sws" role="radiogroup" aria-labelledby="cl">${COLOURS.map(([n], k) => `<button class="swt" role="radio" aria-checked="${ws().colour === k}" data-a="colour:${k}">${shape({ ini: "", colour: k, shape: ws().shape }, "sm")}${n}</button>`).join("")}</div></div><p class="muted" style="padding:0 4px;font-size:13px">Everyone in ${ws().name} sees this colour.</p></section>`}</div></div>`,
  projects: () => `<div class="body narrow">${head("Projects", "Each one has its own menu and colour")}${STK(CARD(...PROJ.map(kid)))}</div>`,
};
const money = (n) => `<span class="num" style="font-weight:580">IDR ${n}</span>`;
const ring = (pct) => `<svg viewBox="-55 -55 110 110" role="img" aria-label="${pct}% done"><circle r="40" fill="none" stroke="var(--track)" stroke-width="13"/><circle r="40" fill="none" stroke="var(--brand)" stroke-width="13" stroke-linecap="round" stroke-dasharray="${pct * 2.513} 252" transform="rotate(-90)"/></svg>`;
const projPages = {
  overview: () => { const x = at().sp.pr; return `<div class="body">${head("Overview", x.note)}<div class="cols even"><section class="hero" style="--p:${x.pct}%">${ring(x.pct)}<div><b>${x.pct}% done</b><p>Next: ${x.next}</p></div></section>${SEC("Money", "", CARD(R(ico("Wallet"), "Spent so far", "Of IDR 240,000,000", money("148,800,000"), `go:p/${x.id}/money`), R(ico("ReceiptText"), "1 invoice waiting", "Toko Bangunan Jaya", bdg("Due today", "today"), `go:p/${x.id}/money/invoices`)))}</div>${SEC("This week", 3, CARD(R(ico("Store"), "Tile delivery", "Granito Jaya", bdg("Jan 5")), R(ico("UsersRound"), "Site visit with Sari", "10:00 AM", bdg("Jan 6")), R(ico("FileText"), "Sign the change order", "Kitchen counter", bdg("Jan 8"))))}</div>`; },
  plan: (v) => v === "board" ? `<div class="body">${head("Board", "")}<div class="board">${SEC("To do", 2, CARD(R("", "Order the lamps", "Lighting"), R("", "Paint the hallway", "Finishing")))}${SEC("Doing", 2, CARD(R("", "Tile the bathroom", "Wet works"), R("", "Kitchen counter", "Joinery")))}${SEC("Done", 2, CARD(R("", "Move the wiring", "Electrical"), R("", "New roof battens", "Structure")))}</div></div>` : `<div class="body narrow">${head("Timeline", "December to February")}${CARD(...[["Structure", 0, 30, 1], ["Wet works", 25, 35, 1], ["Joinery", 45, 30, 0], ["Finishing", 70, 28, 0]].map(([n, a, c, on]) => `<div class="row"><b style="width:92px;flex:none">${n}</b><span class="gt"><i style="left:${a}%;width:${c}%" class="${on ? "on" : ""}"></i></span></div>`))}</div>`,
  money: (v, s) => ({
    summary: () => `<div class="body narrow">${head("Summary", "")}${STK(CARD(R("", "Budget", "Agreed in October", money("240,000,000")), R("", "Spent", "62% of the budget", money("148,800,000")), R("", "Left", "Enough for finishing", money("91,200,000"))))}</div>`,
    invoices: () => `<div class="body narrow">${head("Invoices", "1 waiting for you")}${STK(CARD(R("", "Toko Bangunan Jaya", "IDR 12,400,000", bdg("Due today", "today")), R("", "Granito Jaya", "IDR 31,750,000", bdg("Paid")), R("", "Listrik Mandiri", "IDR 8,900,000", bdg("Paid"))))}</div>`,
    reports: () => `<div class="body narrow">${s === "monthly" ? head("Monthly", "Spent each month, in millions") + STK(chart("Spending", "Materials and labour", grid(D.map(([a, c], k) => { const x = 46 + k * 63; return `<rect x="${x}" y="${180 - a * .28}" width="18" height="${a * .28}" rx="4" fill="var(--brand)"/><rect x="${x + 20}" y="${180 - c * .28}" width="18" height="${c * .28}" rx="4" fill="var(--c2)"/>`; }).join("")), [["var(--brand)", "Materials"], ["var(--c2)", "Labour"]])) : head("Suppliers", "Who we paid most") + STK(CARD(R("", "Granito Jaya", "4 invoices", money("62,300,000")), R("", "Toko Bangunan Jaya", "7 invoices", money("48,100,000")), R("", "Listrik Mandiri", "2 invoices", money("17,800,000"))))}</div>`,
  })[v](),
  team: () => `<div class="body narrow">${head("Team", "3 on this project")}${STK(CARD(R(shape(who("Sari Wulandari"), "me"), "Sari Wulandari", "Leads the project"), R(shape(who("Bima Pratama"), "me"), "Bima Pratama", "Site manager"), R(shape(ME, "me"), ME.name, "Approves invoices")))}</div>`,
  files: () => `<div class="body narrow">${head("Files", "")}${empty("Files are on the way", "Drawings and photos will live here.")}</div>`,
};
const accPages = {
  profile: () => `<div class="body narrow"><div class="stk">${head("Profile", "") + `<section class="card"><div class="row" style="min-height:92px">${shape(ME, "me lg")}<div class="grow"><b style="font-size:17px">${ME.name}</b><small class="trunc">${ME.email}</small></div></div><div class="row"><span style="color:#c2410c;display:flex">${i("MailWarning")}</span><div class="grow"><b>Confirm your email</b><small>${S.sent || "We sent a link to your inbox"}</small></div><button class="btn" data-a="resend">Resend</button></div></section><button class="btn full" style="color:var(--bad);background:var(--card)" data-a="out">${i("LogOut")}Sign out</button>`}</div></div>`,
  security: (v) => `<div class="body narrow">${v === "signin" ? head("Sign-in", "How you get into your account") + STK(CARD(R(ico("Mail"), "Email code", ME.email, bdg("On", "today")), R(ico("KeyRound"), "Password", "Last changed in June", i("ChevronRight")))) : head("Devices", "2 signed in") + STK(CARD(R(ico("MonitorSmartphone"), "Chrome on Linux", "Jakarta", bdg("This one", "today")), R(ico("MonitorSmartphone"), "Safari on iPhone", "Yesterday", `<button class="btn">Sign out</button>`)))}</div>`,
  alerts: () => `<div class="body narrow">${head("Alerts", "")}${STK(CARD(...["Tasks due today", "New invites", "Invoices waiting"].map((n, k) => R("", n, "", `<button class="sw" role="switch" aria-checked="${k < 2}" aria-label="${n}"></button>`))))}</div>`,
  workspaces: () => `<div class="body narrow"><div class="stk">${head("Spaces", "Every workspace you belong to") + `<div class="card">${S.spaces.map((s, k) => `<button class="row" data-a="ws:${k}" ${k === S.ws ? 'aria-current="true"' : ""}>${shape(s)}<div class="grow"><b>${s.name}</b><small>${s.role}</small></div>${k === S.ws ? i("Check") : ""}</button>`).join("")}</div>`}</div></div>`,
  look: () => `<div class="body narrow"><div class="stk">${head("Look", "") + `<section class="sec"><h2>Just for you</h2><div class="card">${[["Dark mode", "Your device decides until you change it", "dark", document.documentElement.classList.contains("dark")], ["Compact list", "Show more tasks at once", "dense", S.dense]].map(([a, b, c, d]) => `<div class="row"><div class="grow"><b>${a}</b><small>${b}</small></div><button class="sw" role="switch" aria-checked="${d}" aria-label="${a}" data-a="${c}"></button></div>`).join("")}</div></section>`}</div></div>`,
};
const form = (d) => `<form ${d ? 'class="dlg" role="dialog" aria-modal="true" aria-labelledby="nt"' : 'class="body enter"'} data-f="new"><div class="ttl"><h1 id="nt">New task</h1>${d ? `<button type="button" class="ib" aria-label="Close" data-a="go:tasks" style="margin:-10px -10px -10px 0">${i("X")}</button>` : `<button class="btn pri">Create</button>`}</div><div class="f"><label for="ti">Title</label><div class="in"><input id="ti" name="t"></div></div>${[["Tag", "General", "ChevronDown"], ["Priority", "Normal", "ChevronDown"], ["Due date", "Today", "CalendarDays"]].map(([a, b, c]) => `<div class="f"><span class="lb">${a}</span><button type="button" class="in" style="justify-content:space-between">${b}${i(c)}</button></div>`).join("")}${d ? `<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn plain" data-a="go:tasks">Cancel</button><button class="btn pri">Create task</button></div>` : ""}</form>`;

// ---- navigation
const hot = (n) => `<span class="bdg hot num">${n}<span class="sr"> waiting</span></span>`;
const tab = (n) => `<button class="tab" data-a="go:${n.to}" ${n.cur ? 'aria-current="page"' : ""}><span class="ti ${n.warn ? "dot" : ""}">${i(n.icon)}${n.hot ? `<span class="badge">${n.hot}<span class="sr"> waiting</span></span>` : ""}</span><span class="tl">${n.label}</span></button>`;
// the bar never leaves: pages beside this one on top, where you are underneath, the action always in the same corner
const dock = (formOnly) => {
  const l = level(), up = formOnly ? ["Tasks", "tasks"] : l.up;
  const act = l.act && !formOnly ? `<button class="act" data-a="go:${l.act[3]}" aria-label="${l.act[1]}">${i(l.act[2])}<span aria-hidden="true">${l.act[0]}</span></button>` : "";
  return `<div class="dock ${formOnly ? "solo" : ""}" data-key="${l.key}" data-depth="${l.depth}">${formOnly ? "" : `<div class="bar low"><nav class="pill glass ${l.items.length > 4 ? "five" : ""}" aria-label="${l.name} pages"><i class="blob"></i>${l.items.map(tab).join("")}</nav>${act}</div>`}<div class="crumb glass" data-d="${formOnly ? 0 : l.d}">${up ? `<button class="up" data-a="go:${up[1]}" aria-label="Up to ${up[0]}">${i("CornerLeftUp")}${l.tile ? "" : `<span class="trunc">${up[0]}</span>`}</button>${l.tile ? "" : `<i aria-hidden="true">/</i>`}` : ""}${formOnly ? `<span class="nm trunc">New task</span>` : `<button class="nm" data-a="open:menu" aria-haspopup="dialog" aria-expanded="${S.open === "menu"}" aria-label="${l.name}. Open menu">${l.tile ? shape(l.tile, "xs " + (l.tile.me ? "me" : "")) : ""}<span id="cn" class="trunc">${l.name}</span>${i("ChevronsUpDown")}</button><span class="end"><button class="sx" data-a="open:find" aria-label="Search">${i("Search")}</button><button class="sx" data-a="go:account" aria-label="Your account"><span class="dot">${shape(ME, "me xs")}</span></button></span>`}</div></div>`;
};
// one row for every list in the menu: leading icon or tile, label, one quiet line, one badge
const marksOn = () => deepRail() === "marks";
const it = ({ to, fly, label, icon, tile, note, badge = "", on, cur, tog = "", cls = "", up }) => `<li class="${up === undefined ? "" : "u" + up}" ${marksOn() ? `data-fl="${to}" data-nm="${label}"` : ""}><div class="ir"><button class="it ${cls} ${on ? "on" : ""} ${note ? "two" : ""}" data-a="${fly ? `open:fly-${fly}` : `go:${to}`}" ${fly ? `aria-haspopup="dialog" aria-expanded="${S.open === "fly-" + fly}"` : ""} ${marksOn() ? "" : `title="${label}"`} ${cur ? 'aria-current="page"' : ""}>${tile ? shape(tile, "sm") : icon ? `<span class="ti">${i(icon)}</span>` : ""}<span class="grow"><span class="trunc">${label}</span>${note ? `<small class="trunc">${note}</small>` : ""}</span>${badge}</button>${tog}</div>`;
// one mark per page inside a section, deeper pages shorter
const flat = (n) => n.views.flatMap((v) => [{ v, d: 0, to: n.id + "/" + v.id }, ...v.views.map((y) => ({ v: y, d: 1, to: n.id + "/" + v.id + "/" + y.id }))]);
const tree = (rail) => {
  const { sp, sec, view, sub } = at(), b = sp.base;
  const node = (n, pre, d, cur, next) => {
    const to = pre + n.id, key = sp.key + to, kids = n.views.length > 0, fly = d === 0 && kids && rail && deepRail() === "flyout", open = kids && (rail ? deepRail() === "unfold" && n === cur : S.tog[key] ?? n === cur), on = n === cur;
    return it({ to, fly: fly ? n.id : "", note: fly && on ? [sub, view].find(Boolean)?.label : "", label: n.label, icon: d ? "" : n.icon, on, up: on ? [sec, view, sub].filter(Boolean).length - 1 - d : undefined, cur: on && !open, badge: open ? "" : n.soon ? bdg("Soon") : n.hot ? hot(n.hot) : n.warn ? `<span class="wd"><span class="sr">Needs attention</span></span>` : n.n ? `<span class="n num">${n.n()}</span>` : "", tog: kids && !rail ? `<button class="tg" data-a="tog:${key}" aria-expanded="${open}" aria-label="${n.label} pages">${i("ChevronRight")}</button>` : "" }) + (open ? `<ul class="branch" aria-label="${n.label} pages">${n.views.map((v) => node(v, to + "/", d + 1, on ? next[0] : null, next.slice(1))).join("")}</ul>` : "") + (d === 0 && on && marksOn() ? ((ls) => `<button class="mks" data-m ${kids ? 'aria-haspopup="true" aria-expanded="false"' : ""} aria-current="page" aria-label="${ls.join(", ")}${kids ? ". Show pages" : ""}" style="--n:${ls.length}">${ls.map((l, k) => `<span class="ly u${ls.length - 1 - k}" style="--k:${k};--up:${ls.length - 1 - k}">${k === ls.length - 1 ? `<span class="fi">${i(n.icon)}</span>` : ""}<span class="wh">${l}</span></span>`).join("")}${n.hot && hot(n.hot) || ""}</button>`)([n.label, ...(kids ? [view?.label, sub?.label] : [])].filter(Boolean)) : "") + "</li>";
  };
  if (rail && deepRail() === "swap" && level().d > 1) { const l = level(); return `<div class="tree" data-sp="${sp.key}"><i class="mark"></i><ul class="grp">${it({ to: l.up[1], label: l.d > 2 ? l.up[0] : "Menu", icon: "CornerLeftUp", cls: "back" })}</li></ul><ul class="grp" aria-label="${l.name} pages">${l.items.map((n) => it({ to: n.to, label: n.label, icon: n.icon, on: n.cur, cur: n.cur, badge: n.hot ? hot(n.hot) : "" }) + "</li>").join("")}</ul></div>`; }
  const back = sp.parent ? `<ul class="grp">${it({ to: sp.up, label: rail ? "Back" : `Back to ${sp.parent.name}`, icon: "CornerLeftUp", cls: "back" })}</li></ul>` : "";
  return `<div class="tree" data-sp="${sp.key}"><i class="mark"></i>${back}${sp.groups.map((gr) => { const items = gr.items.filter((n) => !rail || !n.menu || n === sec); return items.length ? `<div class="grp">${gr.label && !rail ? `<p class="gl">${gr.label}</p>` : ""}<ul>${items.map((n) => n.kids && !rail ? PROJ.map((x) => it({ to: `p/${x.id}/overview`, label: x.name, note: x.note, tile: x, badge: bdg(x.left, x.left === "Today" ? "today" : "") }) + "</li>").join("") + it({ to: n.id, label: "All projects", icon: n.icon, cur: n === sec }) + "</li>" : node(n, b, 0, sec, [view, sub])).join("")}</ul></div>` : ""; }).join("")}</div>`;
};
const spaceCard = () => { const { sp } = at(); return `<button class="ws" data-a="open:ws" aria-haspopup="dialog" aria-expanded="${S.open === "ws"}">${shape(sp.tile, sp.tile.me ? "me" : "", desk() ? "ws" : "")}<span class="grow"><small class="eb">${sp.kind}</small><b class="trunc">${sp.name}</b></span>${i("ChevronsUpDown")}</button>`; };
const side = () => {
  const rail = nav() === "rail", key = OS === "apple" ? "⌘" : "Ctrl ", tip = rail ? "Open sidebar" : "Close sidebar", acc = at().sp.key === "account";
  return `${nav() === "over" ? '<div class="scrim over" data-a="side"></div>' : ""}<nav class="side" aria-label="Main"><button class="ib tgl" data-a="side" aria-expanded="${!rail}" aria-label="${tip}" title="${tip} (${key}B)">${i("PanelLeft")}</button>${spaceCard()}<button class="find" data-a="open:find">${i("Search")}<span class="grow">Search or jump to</span><kbd>${key}K</kbd></button>${tree(rail)}<div class="foot"><button class="ws ${acc ? "here" : ""}" data-a="open:me" aria-haspopup="dialog" aria-expanded="${S.open === "me"}"><span class="dot">${shape(ME, "me", desk() ? "me" : "")}</span><span class="grow"><b class="trunc">${ME.name}</b><small class="trunc">Confirm your email</small></span>${i("ChevronsUpDown")}</button></div></nav>`;
};
const results = () => {
  const s = S.find.toLowerCase(), hit = (t) => t.toLowerCase().includes(s);
  const { sp } = at(), walk = (l, pre, from) => l.flatMap((n) => [{ l: from ? `${from}: ${n.label}` : n.label, ic: n.icon, a: "go:" + pre + n.id, deep: !!from }, ...walk(n.views, pre + n.id + "/", n.label)]);
  const spaces = [...S.spaces.map((x, k) => ({ l: x.name, sh: x, a: `ws:${k}`, sub: "Workspace" })), ...PROJ.map((x) => ({ l: x.name, sh: x, a: `go:p/${x.id}/overview`, sub: "Project" }))];
  const g = [[`In ${sp.name}`, walk(sp.nav, sp.base, "")], ["Do", [{ l: "New task", ic: "Plus", a: "go:new" }, { l: "Invite someone", ic: "UserPlus", a: "go:members/invites" }, { l: "Switch light and dark", ic: "Moon", a: "dark" }, { l: "Sign out", ic: "LogOut", a: "out" }]], ["Go to", spaces], ["Tasks", s ? S.tasks.map((t) => ({ l: t.t, ic: "ListChecks", a: `go:tasks/${t.done ? "done" : "all"}~${t.id}`, sub: t.d })) : []]];
  let n = 0; const html = g.map(([h, l]) => { const m = l.filter((x) => (s ? hit(x.l) : !x.deep)); return m.length ? `<div role="group" aria-label="${h}"><p class="lbl">${h}</p>${m.map((x) => { const k = n++; return `<button class="opt ${k === S.at ? "at" : ""}" role="option" id="o${k}" aria-selected="${k === S.at}" tabindex="-1" data-a="${x.a}">${x.sh ? shape(x.sh, "sm") : i(x.ic)}<b class="trunc">${x.l}</b>${x.sub ? `<small class="e">${x.sub}</small>` : ""}</button>`; }).join("")}</div>` : ""; }).join("");
  S.n = n; return html || `<p class="muted" style="padding:24px 14px" role="status">Nothing matches "${S.find.replace(/</g, "&lt;")}".</p>`;
};
const overlay = () => {
  const scrim = (c = "") => `<div class="scrim ${c}" data-a="open:"></div>`, rail = nav() === "rail", { sp } = at();
  const o = (a, x, note, on) => `<button class="opt" data-a="${a}" ${on ? 'aria-current="true"' : ""}>${shape(x, x.me ? "me" : "")}<span class="grow"><b class="trunc">${x.name}</b><small class="trunc">${note}</small></span>${on ? i("Check") : ""}</button>`;
  if (S.open === "ws") return scrim(desk() ? "clear" : "") + `<div role="dialog" aria-label="Switch space" ${desk() ? `class="pop" style="left:${rail ? 84 : 12}px;top:${rail ? 12 : 72}px;width:288px;transform-origin:30px 0"` : 'class="sheet"'}><p class="lbl">Workspaces</p>${S.spaces.map((x, k) => o(`ws:${k}`, x, x.role, sp.key === "ws" + k)).join("")}${S.ws ? "" : `<p class="lbl">Projects in ${ws().name}</p>${PROJ.map((x) => o(`go:p/${x.id}/overview`, x, x.note, sp.key === x.id)).join("")}`}<p class="lbl">You</p>${o("go:account", { ...ME, me: 1 }, "Your account", sp.key === "account")}</div>`;
  if (S.open.startsWith("fly-")) { const id = S.open.slice(4), n = sp.nav.find((x) => x.id === id), { sec, view, sub } = at(); if (!n) return ""; const row = (v, to, d, on, nx) => `<button class="opt" style="padding-left:${12 + d * 18}px" data-a="go:${to}" ${on && !v.views.length ? 'aria-current="page"' : ""}><span class="grow">${v.label}</span>${v.hot && !v.views.length ? hot(v.hot) : ""}${on && !v.views.length ? i("Check") : ""}</button>` + v.views.map((y) => row(y, to + "/" + y.id, d + 1, on && y === nx)).join(""); return scrim("clear") + `<div role="dialog" aria-label="${n.label} pages" class="pop" style="left:84px;top:${S.y || 300}px;width:216px;transform-origin:0 20px"><p class="lbl">${n.label}</p>${n.views.map((v) => row(v, sp.base + n.id + "/" + v.id, 0, n === sec && v === view, sub)).join("")}</div>`; }
  if (S.open === "me") return scrim("clear") + `<div role="dialog" aria-label="Your account" class="pop" style="left:${rail ? 84 : 12}px;bottom:${rail ? 12 : 72}px;width:236px;transform-origin:30px 100%">${accSpace().nav.map((v) => `<button class="opt" data-a="go:account/${v.id}">${i(v.icon)}${v.label}</button>`).join("")}<hr><button class="opt" data-a="out">${i("LogOut")}Sign out</button></div>`;
  if (S.open === "menu") return scrim() + `<div role="dialog" aria-modal="true" aria-label="Menu" class="sheet menu">${spaceCard()}${tree(false)}</div>`;
  if (S.open === "find") return scrim() + `<div role="dialog" aria-modal="true" aria-label="Search" class="${desk() ? "pal" : "sheet"}"><div class="pin">${i("Search")}<input id="fi" role="combobox" aria-expanded="true" aria-controls="fr" aria-activedescendant="o${S.at}" aria-label="Search or jump to" placeholder="Search or jump to" autocomplete="off" value="${S.find}"><button class="ib phone" style="width:44px;margin-right:-12px" aria-label="Close" data-a="open:">${i("X")}</button></div><div class="res" id="fr" role="listbox" aria-label="Results">${results()}</div></div>`;
  return "";
};

// ---- motion: a spring sampled into linear(), so it runs off the main thread and can be interrupted
const SPRING = `linear(${Array.from({ length: 31 }, (_, k) => { const t = k / 30 * 1.35, z = .74, w = 11, d = w * Math.sqrt(1 - z * z); return k === 30 ? 1 : (1 - Math.exp(-z * w * t) * (Math.cos(d * t) + (z * w / d) * Math.sin(d * t))).toFixed(4); }).join(",")})`;
const seat = (box, el, blob) => { if (!box || !el || !blob) return null; const a = box.getBoundingClientRect(), b = el.getBoundingClientRect(); const r = { x: b.left - a.left + box.scrollLeft, y: b.top - a.top + box.scrollTop, w: b.width, h: b.height }; blob.style.width = r.w + "px"; blob.style.height = r.h + "px"; blob.style.transform = `translate(${r.x}px,${r.y}px)`; blob.style.top = "0"; return r; };
const slide = (el, a, b, ms = 420) => { if (calm || !a || !b || (a.x === b.x && a.y === b.y && a.w === b.w)) return; el.animate([{ transform: `translate(${a.x}px,${a.y}px)`, width: a.w + "px" }, { transform: `translate(${b.x}px,${b.y}px)`, width: b.w + "px" }], { duration: ms, easing: SPRING }); };
let was = {};
const settle = () => {
  const now = { path: raw(), lv: $(".dock")?.dataset.key, dp: +$(".dock")?.dataset.depth }, pill = $(".pill"), cur = pill?.querySelector("[aria-current]"), blob = $(".blob");
  if (pill && pill.offsetWidth) {
    now.blob = seat(pill, cur, blob); now.pr = pill.getBoundingClientRect();
    if (was.lv && was.lv === now.lv) slide(blob, was.blob, now.blob);
    else if (was.lv && was.lv !== now.lv && !calm) {
      const deep = now.dp >= was.dp;
      if (was.tabs) { const g = document.createElement("div"); g.className = "ghost"; g.inert = true; g.setAttribute("aria-hidden", "true"); g.innerHTML = was.tabs; g.style.width = was.pr.width + "px"; pill.append(g); g.animate([{ opacity: 1 }, { opacity: 0, filter: "blur(4px)" }], { duration: 170, easing: "ease-out", fill: "forwards" }).onfinish = () => g.remove(); }
      pill.animate([{ width: was.pr.width + "px", transform: `translateY(${was.pr.top - now.pr.top}px)` }, { width: now.pr.width + "px", transform: "none" }], { duration: 460, easing: SPRING });
      [...pill.querySelectorAll(":scope>.tab,:scope>.hub")].forEach((t, k) => t.animate([{ opacity: 0, filter: "blur(4px)", transform: `translateX(${deep ? 16 : -16}px) scale(.94)` }, { opacity: getComputedStyle(t).opacity, filter: "none", transform: "none" }], { duration: 300, delay: 26 * k, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
      $(".act")?.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, delay: 60, easing: SPRING, fill: "backwards" });
      const name = $("#cn"); if (deep && name && was.label) { const n = name.getBoundingClientRect(); name.animate([{ transform: `translate(${was.label.left - n.left}px,${was.label.top - n.top}px) scale(.79)`, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], { duration: 460, easing: SPRING }); }
    }
  }
  const sc = [...document.querySelectorAll(".tree")].find((x) => x.offsetWidth), mark = sc?.querySelector(".mark"); if (sc) { const at2 = [...sc.querySelectorAll("[aria-current=page]")].find((x) => x.offsetWidth); now.mark = seat(sc, marksOn() ? at2?.closest("li") : at2, mark); if (!at2) mark.style.width = 0; if (was.nav === nav() && was.sp === sc.dataset.sp) slide(mark, was.mark, now.mark, 380); if (at2) at2.scrollIntoView({ block: "nearest" }); now.sp = sc.dataset.sp;
    if (!calm && was.sp && was.sp !== now.sp) { const dir = at().sp.depth > (was.sd || 0) ? 28 : -28; [...sc.querySelectorAll(":scope>.grp")].forEach((x, k) => x.animate([{ opacity: 0, transform: `translateX(${dir}px)` }, { opacity: 1, transform: "none" }], { duration: 340, delay: 30 * k, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" })); } }
  now.sd = at().sp.depth;
  const vs = $(".views"); if (vs) { now.vs = seat(vs, vs.querySelector("[aria-current]"), $(".mark2")); if (was.lv === $(".dock")?.dataset.key) slide($(".mark2"), was.vs, now.vs, 380); }
  now.nav = nav(); const cols = getComputedStyle($(".shell") || document.body).gridTemplateColumns;
  if (!calm && was.nav && was.nav !== now.nav) { if (roomy() && !$(".pane")) $(".shell").animate([{ gridTemplateColumns: was.cols }, { gridTemplateColumns: cols }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" }); else if (now.nav === "over") $(".side").animate([{ transform: "translateX(-105%)" }, { transform: "none" }], { duration: 420, easing: SPRING }); $(".side")?.querySelectorAll(".grow,kbd,.branch").forEach((x) => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 80, fill: "backwards" })); }
  now.cols = cols; now.pane = !!$(".pane");
  if (!calm && deepRail() === "unfold" && was.sec && was.nav === "rail" && was.sec !== at().sec.id) { const br = $(".side .branch"); if (br) br.animate([{ height: "0px", opacity: 0, overflow: "hidden" }, { height: br.offsetHeight + "px", opacity: 1, overflow: "hidden" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" }); }
  now.sec = at().sec.id; was = now;
};
const enterFrom = () => { if (!was.path || was.path === raw() || was.path.split("~")[0] === raw().split("~")[0]) return ""; const l = level(), k = (r) => l.items.findIndex((n) => at(r).path.startsWith(n.to)); if (l.key !== was.lv) return "enter"; return k(raw()) > k(was.path) ? "enter from-r" : "enter from-l"; };
// closed sidebar: the pages beside this one move into the page, with the same way up as the phone bar
const views = () => { const l = level(); return nav() === "rail" && !deepRail() && l.d > 1 ? `<div class="vw">${l.d > 2 ? `<button class="ib upb" data-a="go:${l.up[1]}" aria-label="Up to ${l.up[0]}">${i("CornerLeftUp")}</button>` : ""}<nav class="views" aria-label="${l.name} pages"><i class="mark2"></i>${l.items.map((n) => `<button data-a="go:${n.to}" ${n.cur ? 'aria-current="page"' : ""}>${i(n.icon)}<span>${n.label}</span>${n.hot ? hot(n.hot) : ""}</button>`).join("")}</nav></div>` : ""; };
// a record opens on its own layer: beside the list when there is room, in its place when there is not
const paned = () => desk() && innerWidth - (nav() === "open" ? 264 : 80) >= 880;
const detail = (t, full) => { const back = at().path, f = (n, v) => `<div class="fact"><span>${n}</span><b>${v}</b></div>`, [m1, m2] = t.m.includes("·") ? t.m.split(" · ") : ["Normal", t.m]; const H = full ? "h1" : "h2";
  return `<div class="dt"><div class="dh"><${H}>${t.t}</${H}><button class="ib" data-a="go:${back}" aria-label="Close task">${i("X")}</button></div><div class="facts">${f("Due", t.d || "No date")}${f("Priority", m1)}${f("Tag", m2)}${f("For", ME.name)}</div><div class="note"><b>Notes</b><p>Ask Sari for the bank details before paying. The venue holds the date until Saturday.</p></div><button class="btn pri" data-a="done:${t.id}">${i("Check")}${t.done ? "Open again" : "Mark done"}</button></div>`; };
const shell = () => {
  const r = raw(), { sp, sec, view, sub, rec } = at();
  if (r === "new" && !desk()) return `<div class="shell"><main class="page">${form(false)}</main>${dock(true)}</div>`;
  const all = sp.key === "account" ? accPages : sp.depth ? projPages : pages, side2 = rec && paned();
  return `<div class="shell ${side2 ? "has-pane" : ""}"><a class="skip" href="#main" data-a="skip">Skip to content</a>${side()}<main class="page" id="main" tabindex="-1">${views()}<div class="${enterFrom()}">${rec && !side2 ? `<div class="body narrow">${detail(rec, true)}</div>` : all[sec.id](view?.id, sub?.id)}</div></main>${side2 ? `<aside class="pane ${was.pane ? "" : "fresh"}" aria-label="Task">${detail(rec)}</aside>` : ""}${dock()}${S.undo === null ? "" : `<div class="toast" role="status"><span class="grow trunc">Done: ${S.tasks[S.undo].t}</span><button data-a="undo">Undo</button></div>`}${r === "new" ? `<div class="scrim" data-a="go:tasks"></div>${form(true)}` : ""}${overlay()}</div>`;
};
const skeleton = () => `<div class="shell" aria-busy="true"><div class="side">${`<div class="sk" style="height:44px;margin:6px 10px"></div>`}${[70, 50, 60, 64].map((w) => `<div class="sk" style="height:18px;margin:4px 12px;width:${w}%"></div>`).join("")}</div><main class="page"><div class="body"><div class="sk" style="height:34px;width:190px"></div><div class="sk" style="height:140px;border-radius:28px"></div>${[1, 2].map(() => `<div class="sk" style="height:128px;border-radius:20px"></div>`).join("")}<p role="status" class="sr">Loading</p></div></main></div>`;

// ---- sign-in. The colour and shape come from the address on this device. The server is never asked, so nothing leaks about who has an account.
const person = (r) => r === "invite" ? S.spaces[0] : S.email && r !== "sign-in" ? who(S.email.split("@")[0], S.email) : null;
const auth = (r) => {
  const p = person(r), full = S.bloom ? 6 : r === "code" ? S.code.length : r === "name" ? 6 : 0;
  const want = { members: "Sign in to open Members.", charts: "Sign in to open Charts.", account: "Sign in to open your account.", tasks: "Sign in to open Tasks." }[S.want];
  const err = S.err ? `<p class="err" role="alert" id="er">${S.err}</p>` : "";
  const mail = (auto = "username") => `<div class="f"><label for="em">Email</label><div class="in ${S.err ? "bad" : ""}"><input id="em" name="email" type="email" autocomplete="${auto}" placeholder="you@example.com" value="${S.email}" ${S.err ? 'aria-invalid="true" aria-describedby="er"' : ""}></div>${err}</div>`;
  const f = {
    "sign-in": () => `<div><h1>What is your email?</h1><p class="sub">We sign you in, or set you up if you are new.</p></div>${want ? `<p class="why">${i("Lock")}${want}</p>` : ""}<form data-f="email" novalidate>${mail()}<button class="btn pri full">Continue</button></form><button class="btn plain" style="margin:-8px 0 -10px" data-a="go:password">${i("KeyRound")}Use a password</button>`,
    code: () => `<div><h1>Check your email</h1><p class="sub">Type the 6-digit code we sent to</p></div><div class="to"><span class="grow trunc" style="font-weight:620">${S.email || ME.email}</span><button type="button" class="lnk" data-a="go:sign-in">Change</button></div><form data-f="code"><label class="otp"><span class="sr">Code</span>${[0, 1, 2, 3, 4, 5].map((k) => `<span class="${k < S.code.length ? "fill" : k === S.code.length ? "on" : ""}">${S.code[k] || ""}</span>`).join("")}<input id="otp" aria-label="6-digit code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${S.code}"></label></form>${err}<p class="muted">Nothing yet? Check spam or <button class="lnk" data-a="resend">send a new code</button>. <span role="status">${S.sent}</span></p>`,
    password: () => `<div><h1>Use your password</h1><p class="sub">For accounts that already have one.</p></div><form data-f="password">${mail()}<div class="f"><div style="display:flex;justify-content:space-between"><label for="pw">Password</label><button type="button" class="lnk" data-a="go:sign-in">Forgot it?</button></div><div class="in"><input id="pw" type="password" autocomplete="current-password" placeholder="Your password"></div></div><button class="btn pri full">Sign in</button></form><button class="btn plain" style="margin:-8px 0 -10px" data-a="go:sign-in">${i("Mail")}Email me a code instead</button>`,
    name: () => `<div><h1>What should we call you?</h1><p class="sub">Your team sees this on tasks and in Members.</p></div><form data-f="name"><div class="f"><label for="nm">Name</label><div class="in"><input id="nm" autocomplete="name" placeholder="Dewi Lestari"></div></div><button class="btn pri full">Start</button></form>`,
    invite: () => `<div><h1>Join Studio Ruang</h1><p class="sub">Sari Wulandari invited you as a Member.</p></div><div class="to"><span class="grow trunc" style="font-weight:620;padding-right:10px">raka@example.com</span></div><button class="btn pri full" data-a="invite">Continue</button><p class="muted" style="margin-top:-6px">We send a 6-digit code to this address.</p>`,
  }[r]();
  const face = p || { ini: "", colour: null, shape: 0 };
  const medal = (c) => p && (!LOOK || r === "invite") ? shape(face, `medal ${c}`) : "";
  return `<div class="auth"><svg class="bloom ${ART} ${S.err && r === "code" ? "shake" : ""}" viewBox="-55 -55 110 110" aria-hidden="true"><g class="${S.bloom ? "all" : p ? "open" : "bud"}"><g style="transform:rotate(30deg)">${art(full)}</g></g></svg><p class="brandline">${APP}</p>${medal("out")}<main class="isle" style="view-transition-name:isle">${medal("in-card")}${f}</main></div>`;
};
const themeFor = (r) => (AUTH.includes(r) ? (LOOK ? HUE : person(r)?.colour ?? 0) : at(r).sp.tile.colour);
const lab = () => SHOT ? "" : `<div class="lab"><button data-a="lab" aria-expanded="${!!S.lab}">Prototype</button>${S.lab ? `<div>${[["Into a project", "go:p/lestari/money/reports/monthly", 0], ["Your account", "go:account", 0], ["Light or dark", "dark", 0], ...["apple", "android", "windows", "linux"].map((o) => [o[0].toUpperCase() + o.slice(1), `os:${o}`, OS === o]), ["Loading", "go:loading", 0], ["Sign out", "out", 0], ["Invite link", "seeinvite", 0]].map(([l, a, y]) => `<button data-a="${a}" class="${y ? "y" : ""}">${l}</button>`).join("")}</div>` : ""}</div>`;
function paint() {
  let r = raw(); if (r === "loading") { $("#app").innerHTML = skeleton() + lab(); was = {}; return; }
  if (!S.in && !AUTH.includes(r)) { S.want = r.split(/[/~]/)[0]; if (S.want === "home") S.want = ""; r = "sign-in"; }
  if (S.in && AUTH.includes(r) && !S.bloom) r = "home";
  const root = document.documentElement; root.style.cssText = tint(themeFor(r)); root.dataset.nav = nav(); root.classList.toggle("rm", marksOn());
  const keep = document.activeElement?.dataset?.a || (document.activeElement?.id && "#" + document.activeElement.id), same = $("#app").dataset.r === r, y = $(".page")?.scrollTop;
  const lbl = $(".pill [aria-current] .tl")?.getBoundingClientRect(), tapped = S.tap && document.contains(S.tap) ? S.tap.querySelector(".tl")?.getBoundingClientRect() : null; if (was) { was.label = tapped || lbl; was.tabs = $(".pill")?.innerHTML; }
  $("#app").innerHTML = (AUTH.includes(r) ? auth(r) : shell()) + lab(); $("#app").dataset.r = r; S.tap = null;
  if (same && $(".page")) $(".page").scrollTop = y;
  if (AUTH.includes(r)) was = {}; else settle();
  const { sp, sec, view, sub, rec } = at(); document.title = AUTH.includes(r) ? `Sign in · ${APP}` : r === "new" ? `New task · ${APP}` : [rec?.t, sub?.label, view?.label, sec.label, sp.name].filter(Boolean).join(" · ");
  const f = S.open === "find" ? "#fi" : { code: "#otp", "sign-in": desk() ? "#em" : "", name: "#nm", new: "#ti" }[r];
  if (f && $(f)) { $(f).focus(); const e = $(f); e.setSelectionRange && e.type !== "email" && e.setSelectionRange(e.value.length, e.value.length); }
  else if (S.focus) { $(S.focus)?.focus(); S.focus = ""; }
  else if (keep) (keep[0] === "#" ? $(keep) : $(`[data-a="${keep}"]`))?.focus({ preventScroll: true });
}
// the marks grow into names. Pointing opens it after a beat, a click or Enter opens it at once, leaving gives a moment of grace.
let bl = null, blT = 0;
const unbloom = (back) => { clearTimeout(blT); if (!bl) return; const { el, li } = bl; bl = null; li.querySelector(".mks")?.setAttribute("aria-expanded", "false"); li.classList.remove("lit"); if (back) (li.querySelector(".mks") || li.querySelector(".it"))?.focus(); if (calm) return el.remove(); el.style.pointerEvents = "none"; el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(-6px) scale(.98)" }], { duration: 130, easing: "ease-in", fill: "forwards" }).onfinish = () => el.remove(); };
const first = (el) => (el.querySelector("button[aria-current]") || el.querySelector("button"))?.focus();
const bloom = (li, focus) => {
  clearTimeout(blT); if (bl?.li === li) { if (focus) first(bl.el); return; } const swap = !!bl; unbloom();
  const { sp, sec, view, sub } = at(), n = sp.nav.find((x) => sp.base + x.id === li.dataset.fl), rows = n ? flat(n) : [], cur = n === sec ? sub || view : null, el = document.createElement("div"); if (!rows.length) return;
  el.className = "blm " + (rows.length ? "" : "tip"); if (rows.length) { el.setAttribute("role", "group"); el.setAttribute("aria-label", li.dataset.nm + " pages"); }
  el.innerHTML = `<p>${li.dataset.nm}</p>` + rows.map((x) => x.v.views.length ? `<span class="hd">${x.v.label}</span>` : `<button class="${x.d ? "nst" : ""}" data-a="go:${sp.base + x.to}" ${x.v === cur ? 'aria-current="page"' : ""}><span class="lb2">${x.v.label}</span>${x.v.hot ? hot(x.v.hot) : ""}</button>`).join("");
  document.body.append(el); const r = li.getBoundingClientRect(), h = el.offsetHeight, top = rows.length ? Math.max(8, Math.min(r.top, innerHeight - h - 8)) : r.top + (r.height - h) / 2;
  el.style.left = r.right + 4 + "px"; el.style.top = top + "px"; bl = { el, li }; li.classList.add("lit"); li.querySelector(".mks")?.setAttribute("aria-expanded", "true");
  if (!calm) {
    const E = "cubic-bezier(.2,.9,.25,1)", ms = [...li.querySelectorAll(".mks i")], bx = el.getBoundingClientRect();
    if (!rows.length || !li.querySelector(".mks")) el.animate([{ opacity: 0, transform: `translateX(${swap ? -3 : -8}px)` }, { opacity: 1, transform: "none" }], { duration: rows.length ? 200 : 130, easing: E });
    else {
      const m = li.querySelector(".mks").getBoundingClientRect(), a = Math.max(0, m.top - bx.top), z = Math.max(0, bx.bottom - m.bottom);
      el.animate([{ clipPath: `inset(${a}px 78% ${z}px -30px round 12px)`, transform: "translateX(-14px)", opacity: .2 }, { clipPath: "inset(-40px -40px -60px -40px round 18px)", transform: "none", opacity: 1 }], { duration: 340, easing: E });
      [...el.querySelectorAll("p~*")].forEach((row, k) => { const q = ms[k]?.getBoundingClientRect(); if (!q) return; const t = row.querySelector(".lb2") || row, w = row.getBoundingClientRect(); t.animate([{ opacity: 0, transform: `translate(${q.left - w.left - 8}px,${q.top - w.top - w.height / 2}px) scale(.35,.12)`, transformOrigin: "0 50%" }, { opacity: 1, offset: .55 }, { opacity: 1, transform: "none", transformOrigin: "0 50%" }], { duration: 360, delay: k * 18, easing: E, fill: "backwards" }); });
    }
  }
  if (focus) first(el);
};
document.addEventListener("pointerover", (e) => { if (e.pointerType === "touch") return; const li = e.target.closest?.("[data-fl]"); if (li) { clearTimeout(blT); if (bl?.li !== li) blT = setTimeout(() => li.isConnected && bloom(li), bl ? 60 : 160); } else if (e.target.closest?.(".blm:not(.tip)")) clearTimeout(blT); else { clearTimeout(blT); if (bl) blT = setTimeout(unbloom, 280); } });
document.addEventListener("focusin", (e) => { const li = e.target.closest?.("[data-fl]"); if (li && e.target.matches(":focus-visible") && !li.querySelector(".mks")) bloom(li); else if (bl && !e.target.closest?.(".blm") && li !== bl.li) unbloom(); });
document.addEventListener("click", (e) => { const li = e.target.closest("[data-fl]"), m = li?.querySelector(".mks"); if (m) { e.stopImmediatePropagation(); bl?.li === li && e.detail && e.pointerType === "touch" ? unbloom() : bloom(li, e.detail === 0); } else if (bl) unbloom(); }, true);
document.addEventListener("keydown", (e) => { if (!bl) return; if (e.key === "Escape") { e.stopImmediatePropagation(); unbloom(true); } const l = [...bl?.el.querySelectorAll("button") || []], k = l.indexOf(document.activeElement); if (k >= 0 && ["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); l[(k + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length].focus(); } }, true);
addEventListener("hashchange", () => unbloom());
// the layers slide out from under each other when the level or section changes
let stackKey = "";
const stackUp = () => { const m = document.querySelector(".tree .mks"), key = m ? m.closest("li").dataset.fl + m.style.getPropertyValue("--n") : ""; if (m?.offsetWidth && stackKey && key !== stackKey && !calm) [...m.querySelectorAll(".ly")].forEach((l, k) => k && l.animate([{ transform: `translateY(${-28 * k}px) scale(.94)` }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.3,1.35,.5,1)" })); stackKey = key; };
addEventListener("hashchange", () => requestAnimationFrame(stackUp)); requestAnimationFrame(stackUp);
let last = "";
function render() {
  const key = (AUTH.includes(raw()) || !S.in ? "a" + raw() : "s") + themeFor(!S.in && !AUTH.includes(raw()) ? "sign-in" : raw());
  const big = last && last !== key; last = key;
  big && !calm && document.startViewTransition ? document.startViewTransition(paint) : paint();
}
const enter = () => { S.bloom = true; paint(); setTimeout(() => { S.bloom = false; S.in = true; S.code = ""; const w = S.want; S.want = ""; go(w || "home"); }, calm ? 0 : 520); };
// the one loud moment: finishing something. The circle springs open into the workspace shape and the day's next petal fills.
const cheer = (id) => {
  const ck = document.querySelector(`[data-a="done:${id}"]`); if (!ck) return;
  ck.firstElementChild.animate([{ transform: "scale(.35) rotate(-70deg)" }, { transform: "none" }], { duration: 620, easing: SPRING });
  ck.lastElementChild.animate([{ transform: "scale(0)" }, { transform: "none" }], { duration: 420, delay: 90, easing: SPRING, fill: "backwards" });
  for (let k = 0; k < 6; k++) { const e = document.createElement("i"); e.className = "bit"; ck.append(e); const a = (k / 6) * 6.283 + .3; e.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(calc(-50% + ${Math.cos(a) * 25}px),calc(-50% + ${Math.sin(a) * 25}px)) scale(.2)`, opacity: 0 }], { duration: 520, easing: "cubic-bezier(.1,.8,.3,1)" }).onfinish = () => e.remove(); }
  document.querySelectorAll(".hero").forEach((h) => { const f = [...h.querySelectorAll(".full")].at(-1); f?.animate([{ transform: "scale(.3)" }, { transform: "none" }], { duration: 640, easing: SPRING }); });
};
const dark = () => document.documentElement.classList.toggle("dark");
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]"); if (!b) return; const [a, v] = b.dataset.a.split(/:(.*)/); S.tap = b;
  if (a === "go") { S.sent = ""; go(v); }
  if (a === "open") { const opener = S.open; if (v.startsWith("fly-")) S.y = Math.min(b.getBoundingClientRect().top, innerHeight - 280); S.open = S.open === v ? "" : v; S.find = ""; S.at = 0; S.focus = v ? ".pop button,.sheet button" : `[data-a="open:${opener}"]`; render(); }
  if (a === "ws") { S.ws = +v; go("home"); }
  if (a === "tog") { S.tog[v] = b.getAttribute("aria-expanded") !== "true"; S.focus = `[data-a="${b.dataset.a}"]`; render(); }
  if (a === "colour") { ws().colour = +v; render(); }
  if (a === "done") { const t = S.tasks[+v]; t.done = !t.done; S.undo = t.done ? t.id : null; render(); if (t.done && !calm) cheer(v); }
  if (a === "side") { S.tap = null; toggleSide(); return; }
  if (a === "undo") { S.tasks[S.undo].done = false; S.undo = null; render(); }
  if (a === "os") { q.set("os", v); location.search = q; }
  if (a === "dense") { S.dense = !S.dense; render(); }
  if (a === "dark") { dark(); S.open = ""; render(); }
  if (a === "resend") { S.sent = "Sent. Check your inbox."; render(); }
  if (a === "invite") { S.email = "raka@example.com"; go("code"); }
  if (a === "out") { S.in = false; S.want = ""; S.email = ""; S.lab = 0; go("sign-in"); }
  if (a === "seeinvite") { S.in = false; S.lab = 0; go("invite"); }
  if (a === "lab") { S.lab = !S.lab; render(); }
  if (a === "skip") { e.preventDefault(); $("#main").focus(); }
});
document.addEventListener("submit", (e) => {
  e.preventDefault(); const f = e.target.dataset.f, d = new FormData(e.target);
  if (f === "email") { S.email = d.get("email").trim(); S.err = /.+@.+\..+/.test(S.email) ? "" : "Enter an email address, like you@example.com."; if (S.err) { render(); $("#em").focus(); } else go("code"); }
  if (f === "password" || f === "name") { S.email ||= d.get("email") || ""; enter(); }
  if (f === "new") { const t = d.get("t").trim(); if (t) S.tasks.push({ id: S.tasks.length, t, m: "General", g: "Today", d: "", done: false }); go("tasks"); }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "fi") { S.find = e.target.value; S.at = 0; $("#fr").innerHTML = results(); e.target.setAttribute("aria-activedescendant", "o0"); return; }
  if (e.target.id !== "otp") return; const before = S.code.length; S.code = e.target.value.replace(/\D/g, "").slice(0, 6); S.err = "";
  if (S.code === "000000") { S.code = ""; S.err = "That code is wrong or has expired."; paint(); return; }
  // Patch in place so each petal eases into colour instead of being redrawn.
  document.querySelectorAll(".otp>span:not(.sr)").forEach((b, k) => { b.textContent = S.code[k] || ""; b.className = k < S.code.length ? "fill" : k === S.code.length ? "on" : ""; });
  document.querySelectorAll(".bloom ellipse").forEach((p, k) => { p.setAttribute("class", k < S.code.length ? "full" : "p0"); if (!calm && k >= before && k < S.code.length) p.animate([{ transform: "scale(.7)" }, { transform: "none" }], { duration: 420, easing: SPRING }); });
  $("#er")?.remove(); if (S.code.length === 6) { if (S.email.startsWith("new")) go("name"); else enter(); }
});
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && S.in) { e.preventDefault(); S.open = S.open === "find" ? "" : "find"; S.find = ""; S.at = 0; render(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b" && S.in && desk()) { e.preventDefault(); toggleSide(); return; }
  if (e.key === "Escape" && S.over && !S.open) { toggleSide(); return; }
  if (S.open === "find" && ["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); S.at = (S.at + (e.key === "ArrowDown" ? 1 : S.n - 1)) % S.n; $("#fr").innerHTML = results(); $("#fi").setAttribute("aria-activedescendant", "o" + S.at); $("#o" + S.at)?.scrollIntoView({ block: "nearest" }); return; }
  if (S.open === "find" && e.key === "Enter") { e.preventDefault(); $("#o" + S.at)?.click(); return; }
  if (e.key === "Escape") { if (S.open) { S.focus = `[data-a="open:${S.open}"]`; S.open = ""; render(); } else if (raw() === "new") go("tasks"); else if (at().rec) go(at().path); }
});
addEventListener("hashchange", render); let wd = nav() + roomy(); addEventListener("resize", () => { if (nav() + roomy() !== wd) { S.over = false; wd = nav() + roomy(); was = {}; paint(); } else { was = {}; settle(); } });
document.documentElement.classList.toggle("calm", LOOK); document.documentElement.dataset.os = OS;
if (q.get("theme") === "dark" || (!q.get("theme") && matchMedia("(prefers-color-scheme:dark)").matches)) document.documentElement.classList.add("dark");
document.fonts.ready.then(() => { was = {}; if ($(".shell")) settle(); });
render();
