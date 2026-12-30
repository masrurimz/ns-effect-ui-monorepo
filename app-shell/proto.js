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
const shape = (o, cls = "", vt = "") => `<span class="sh tint ${cls}" style="${tint(o.colour)}${vt ? `;view-transition-name:${vt}` : ""}" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="${outline(LOOK ? (/\bme\b/.test(cls) ? "o" : OS === "android" ? o.shape : "sq") : o.shape)}"/></svg><span>${o.ini}</span></span>`;
const ini = (n) => n.split(/[ .@]/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const who = (name, key = name) => ({ ini: ini(name), colour: hash(key) % COLOURS.length, shape: hash(key + "s") % SHAPES.length });
const petals = (n, full, size = 1) => Array.from({ length: n }, (_, k) => { const sp = 360 / n, rx = Math.min(24, 118 / n) * size; return `<g style="transform:rotate(${k * sp}deg)"><ellipse class="${k < full ? "p1 full" : "p0"}" cx="0" cy="-30" rx="${rx}" ry="21"/></g>`; }).join("");

// six parts that fill as the code is typed. The app picks the drawing, the behaviour is shared.
const art = (full) => ART === "petals" ? petals(6, full) : Array.from({ length: 6 }, (_, k) => { const c = k < full ? "p1 full" : "p0"; if (ART === "bars") return `<rect class="${c}" x="${-47 + k * 16}" y="${26 - [22, 34, 28, 46, 40, 58][k]}" width="13" height="${[22, 34, 28, 46, 40, 58][k]}" rx="3.5"/>`; if (ART === "none") return ""; const a = (d) => { const t = (d * Math.PI) / 180; return `${(40 * Math.sin(t)).toFixed(2)} ${(-40 * Math.cos(t)).toFixed(2)}`; }; return `<path class="${c}" d="M${a(k * 60 + 11)}A40 40 0 0 1 ${a(k * 60 + 49)}"/>`; }).join("");
let stored = ""; try { stored = localStorage.side || ""; } catch {}
const S = {
  closed: q.has("side") ? q.get("side") === "closed" : stored === "closed", over: q.has("over"),
  in: q.get("in") !== "0", email: q.get("email") || "", code: q.get("code") || "", err: q.get("err") || "", open: q.get("open") || "", undo: null, dense: false, sent: "", ws: 0, want: "", flip: q.has("flip"), bar: q.get("bar") || "row", find: "", at: 0, bloom: false,
  spaces: [{ name: "Studio Ruang", role: "Chair", ini: "SR", colour: +(q.get("colour") ?? 0), shape: 0 }, { name: "Rumah Lestari", role: "Member", ini: "RL", colour: 5, shape: 1 }],
  tasks: [["Send the venue deposit", "High · Events", "Overdue", "Sat, 7:15 AM"], ["Draft the invoice for Studio Ruang", "Finance", "Today", "3:00 PM"], ["Call the plumber", "Home", "Today", "5:00 PM"], ["Water the plants", "Home", "Today", "8:00 AM", 1], ["Confirm the caterer", "Events", "Today", "9:00 AM", 1], ["Book train tickets to Bandung", "Travel", "Upcoming", "Tomorrow"], ["Review the March budget with Sari before the board meeting", "Low · Finance", "Upcoming", "Jan 2"], ["Read the lease", "General", "No date", ""]].map((t, id) => ({ id, t: t[0], m: t[1], g: t[2], d: t[3], done: !!t[4] })),
};
const ME = { name: "Dewi Lestari", email: "dewi@studioruang.id", ...who("Dewi Lestari", "dewi@studioruang.id") };
const openIn = (...g) => S.tasks.filter((t) => !t.done && g.includes(t.g));

// ---- one tree. Sidebar, both bars, the section menu and search all read it.
const NAV = [
  { id: "home", label: "Home", icon: "House", views: [] },
  { id: "tasks", label: "Tasks", icon: "ListChecks", act: ["New", "New task", "Plus", "new"], n: () => openIn("Overdue", "Today", "Upcoming", "No date").length, views: [["today", "Today", "Sun"], ["upcoming", "Upcoming", "CalendarDays"], ["all", "All", "Layers"], ["done", "Done", "CircleCheck"]] },
  { id: "charts", label: "Charts", icon: "ChartColumn", views: [["bars", "Bars", "ChartColumn"], ["lines", "Lines", "ChartLine"], ["shares", "Shares", "ChartPie"]] },
  { id: "members", label: "Members", icon: "UsersRound", act: ["Invite", "Invite someone", "UserPlus", "members/invites"], views: [["people", "People", "UsersRound"], ["invites", "Invites", "Mail", 1]] },
  { id: "account", label: "Account", icon: "CircleUserRound", dot: true, views: [["profile", "Profile", "CircleUserRound"], ["workspaces", "Workspaces", "Layers"], ["settings", "Settings", "SlidersHorizontal"]] },
];
const AUTH = ["sign-in", "code", "password", "name", "invite"];
const raw = () => location.hash.replace(/^#\/?/, "") || "home";
const at = (r = raw()) => { const [s, v] = r.split("/"), sec = NAV.find((n) => n.id === (s === "new" ? "tasks" : s)) || NAV[0]; const view = sec.views.find((x) => x[0] === v) || sec.views[0] || null; return { sec, view, path: view ? `${sec.id}/${view[0]}` : sec.id }; };
const go = (r) => { S.open = ""; S.over = false; S.err = ""; S.flip = false; S.find = ""; const n = NAV.find((x) => x.id === r); const to = n?.views[0] ? `${r}/${n.views[0][0]}` : r; if (raw() === to) render(); else location.hash = "/" + to; };
const desk = () => innerWidth >= 600;
// bar under 600. Above it the sidebar is open, or a rail of icons. On a tablet or a phone on its side, opening it floats it over the page.
const roomy = () => innerWidth >= 1024 && innerHeight >= 480;
const nav = () => !desk() ? "bar" : roomy() ? (S.closed ? "rail" : "open") : S.over ? "over" : "rail";
const toggleSide = () => { if (roomy()) { S.closed = !S.closed; try { localStorage.side = S.closed ? "closed" : "open"; } catch {} } else S.over = !S.over; S.focus = '[data-a="side"]'; render(); };
const UA = navigator.userAgent, OS = q.get("os") || (/Android/.test(UA) ? "android" : /iPhone|iPad|Mac/.test(UA) ? "apple" : /Windows/.test(UA) ? "windows" : "linux");

// ---- pages
const ws = () => S.spaces[S.ws];
const head = (title, sub, right = "") => `<header class="top"><div class="grow"><h1>${title}</h1>${sub ? `<p class="lead">${sub}</p>` : ""}</div>${right}</header>`;
const taskRow = (t) => `<div class="row tk ${t.done ? "done" : ""}"><button class="ck" role="checkbox" aria-checked="${t.done}" aria-label="${t.t}" data-a="done:${t.id}"><svg viewBox="-4 -4 108 108" aria-hidden="true"><path d="${outline(LOOK && !t.done ? "o" : ws().shape)}"/></svg>${t.done ? i("Check") : ""}</button><div class="grow"><b>${t.t}</b><small>${t.m}</small></div><span class="due num ${t.g === "Overdue" && !t.done ? "late" : ""}">${t.d}</span></div>`;
const group = (g, l) => l.length ? `<section class="sec"><h2 class="${g === "Overdue" ? "late" : ""}">${g}<span class="num">${l.length}</span></h2><div class="card">${l.map(taskRow).join("")}</div></section>` : "";
const empty = (t, s) => `<div class="card" style="padding:36px 24px;text-align:center"><b style="font-size:16px">${t}</b><p class="muted" style="margin-top:4px">${s}</p></div>`;
const day = () => { const l = S.tasks.filter((t) => t.g === "Today" || t.g === "Overdue"), d = l.filter((t) => t.done).length; return [d, l.length]; };
const hero = () => { const [d, n] = day(), left = n - d; return `<section class="hero" style="--p:${Math.round((d / n) * 100)}%"><svg viewBox="-55 -55 110 110" role="img" aria-label="${d} of ${n} done today">${petals(n, d)}</svg><div><b>${left ? `${left} left for today` : "Today is done"}</b><p>${d} of ${n} done. Each petal is one task.</p></div></section>`; };
const chart = (t, s, svg, leg) => `<section class="card ch"><h2>${t}</h2><p class="muted">${s}</p>${svg}<div class="leg">${leg.map(([c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join("")}</div></section>`;
const D = [[186, 80], [305, 200], [237, 120], [73, 190], [209, 130], [214, 140]], M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], DM = [["var(--brand)", "Desktop"], ["var(--c2)", "Mobile"]];
const grid = (inner) => `<svg viewBox="0 0 420 206" role="img" aria-label="Desktop and mobile visitors by month">${[0, 200, 400, 600].map((v) => `<path d="M34 ${180 - v * .28}H416" stroke="var(--line)"/><text x="28" y="${184 - v * .28}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`).join("")}${M.map((m, k) => `<text x="${65 + k * 63}" y="198" text-anchor="middle" font-size="11" fill="var(--muted)">${m}</text>`).join("")}${inner}</svg>`;
const arc = (R, w, from, to, c) => { const p = (a) => `${(105 + R * Math.sin(a * 6.2832)).toFixed(1)} ${(103 - R * Math.cos(a * 6.2832)).toFixed(1)}`; return `<path d="M${p(from)}A${R} ${R} 0 ${to - from > .5 ? 1 : 0} 1 ${p(to)}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="butt"/>`; };
const pages = {
  home: () => `<div class="body"><div class="phone" style="display:flex;justify-content:space-between;align-items:center"><button class="scope" data-a="open:ws" aria-haspopup="dialog" aria-label="Workspace: ${ws().name}. Switch workspace">${shape(ws(), "", "ws")}<span class="trunc">${ws().name}</span>${i("ChevronsUpDown")}</button><button class="ib" aria-label="Search" data-a="open:find">${i("Search")}</button></div>${head("Good morning, Dewi", "Wednesday, December 30")}
<div class="cols"><div class="stack" style="display:flex;flex-direction:column;gap:22px"><div class="phone">${hero()}</div>${group("Overdue", openIn("Overdue"))}${group("Today", S.tasks.filter((t) => t.g === "Today"))}</div>
<aside class="stack" style="display:flex;flex-direction:column;gap:22px"><div class="desk">${hero()}</div><section class="sec"><h2>In ${ws().name}</h2><div class="card"><button class="row" data-a="go:members/invites"><span style="display:flex">${["Sari Wulandari", "Bima Pratama"].map((n, k) => `<span style="margin-left:${k ? -8 : 0}px">${shape(who(n), "me sm")}</span>`).join("")}</span><div class="grow"><b>1 invite waiting</b><small>3 people so far</small></div>${i("ChevronRight")}</button></div></section></aside></div></div>`,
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
  account: (v) => `<div class="body"><div style="max-width:620px;display:flex;flex-direction:column;gap:22px">${{
    profile: () => head("Profile", "") + `<section class="card"><div class="row" style="min-height:92px">${shape(ME, "me lg")}<div class="grow"><b style="font-size:17px">${ME.name}</b><small class="trunc">${ME.email}</small></div></div><div class="row"><span style="color:#c2410c;display:flex">${i("MailWarning")}</span><div class="grow"><b>Confirm your email</b><small>${S.sent || "We sent a link to your inbox"}</small></div><button class="btn" data-a="resend">Resend</button></div></section><button class="btn full" style="color:var(--bad);background:var(--card);box-shadow:0 0 0 1px var(--line)" data-a="out">${i("LogOut")}Sign out</button>`,
    workspaces: () => head("Workspaces", "") + `<div class="card">${S.spaces.map((s, k) => `<button class="row" data-a="ws:${k}" ${k === S.ws ? 'aria-current="true"' : ""}>${shape(s)}<div class="grow"><b>${s.name}</b><small>${s.role}</small></div>${k === S.ws ? i("Check") : ""}</button>`).join("")}</div>`,
    settings: () => head("Settings", "") + `<section class="sec"><h2 id="cl">Colour of ${ws().name}</h2><div class="card"><div class="sws" role="radiogroup" aria-labelledby="cl">${COLOURS.map(([n], k) => `<button class="swt" role="radio" aria-checked="${ws().colour === k}" data-a="colour:${k}">${shape({ ini: "", colour: k, shape: ws().shape }, "sm")}${n}</button>`).join("")}</div></div><p class="muted" style="padding:0 4px;font-size:13px">Everyone in ${ws().name} sees this colour.</p></section><section class="sec"><h2>Just for you</h2><div class="card">${[["Dark mode", "Your device decides until you change it", "dark", document.documentElement.classList.contains("dark")], ["Compact list", "Show more tasks at once", "dense", S.dense]].map(([a, b, c, d]) => `<div class="row"><div class="grow"><b>${a}</b><small>${b}</small></div><button class="sw" role="switch" aria-checked="${d}" aria-label="${a}" data-a="${c}"></button></div>`).join("")}</div></section>` }[v]()}</div></div>`,
};
const form = (d) => `<form ${d ? 'class="dlg" role="dialog" aria-modal="true" aria-labelledby="nt"' : 'class="body enter"'} data-f="new"><div class="ttl">${d ? "" : `<button type="button" class="ib" aria-label="Close" data-a="go:tasks">${i("X")}</button>`}<h1 id="nt">New task</h1>${d ? `<button type="button" class="ib" aria-label="Close" data-a="go:tasks" style="margin:-10px -10px -10px 0">${i("X")}</button>` : `<button class="btn pri">Create</button>`}</div><div class="f"><label for="ti">Title</label><div class="in"><input id="ti" name="t"></div></div>${[["Tag", "General", "ChevronDown"], ["Priority", "Normal", "ChevronDown"], ["Due date", "Today", "CalendarDays"]].map(([a, b, c]) => `<div class="f"><span class="lb">${a}</span><button type="button" class="in" style="justify-content:space-between">${b}${i(c)}</button></div>`).join("")}${d ? `<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn plain" data-a="go:tasks">Cancel</button><button class="btn pri">Create task</button></div>` : ""}</form>`;

// ---- navigation
const tab = (to, label, icon, cur, extra = "") => `<button class="tab" data-a="go:${to}" ${cur ? 'aria-current="page"' : ""}>${extra === "dot" ? `<span class="dot">${i(icon)}</span>` : i(icon)}<span class="tl">${label}</span>${extra && extra !== "dot" ? `<span class="badge">${extra}<span class="sr"> waiting</span></span>` : ""}</button>`;
const dock = () => {
  const { sec, view } = at(), deep = sec.views.length > 0, one = !deep || (S.bar === "island" && S.flip);
  const tabs = one ? NAV.map((n) => tab(n.id, n.label, n.icon, n.id === sec.id, n.dot ? "dot" : "")).join("") : (S.bar === "island" ? `<button class="hub" data-a="flip" aria-label="${sec.label}. Show all sections" aria-expanded="false">${i(sec.icon)}</button>` : "") + sec.views.map(([id, l, ic, b]) => tab(`${sec.id}/${id}`, l, ic, view[0] === id, b || "")).join("");
  const act = sec.act && !one ? `<button class="act" data-a="go:${sec.act[3]}" aria-label="${sec.act[1]}">${i(sec.act[2])}<span aria-hidden="true">${sec.act[0]}</span></button>` : "";
  const row = S.bar === "row" && deep;
  return `<div class="dock" data-lv="${one ? 1 : 2}"><div class="bar ${row ? "low" : ""}"><nav class="pill glass ${one ? "five" : ""}" aria-label="${one ? "Sections" : sec.label + " views"}"><i class="blob"></i>${tabs}</nav>${act}</div>${row ? `<div class="crumb glass"><button class="up" data-a="go:home">${i("CornerLeftUp")}Home</button><i aria-hidden="true">/</i><button class="nm" data-a="open:secs" aria-haspopup="menu" aria-expanded="${S.open === "secs"}" aria-label="${sec.label}. Switch section"><span id="cn">${sec.label}</span>${i("ChevronsUpDown")}</button><button class="sx" data-a="open:find" aria-label="Search">${i("Search")}</button></div>` : ""}</div>`;
};
const it = (to, label, icon, on, cur, n = "") => `<li><button class="it ${on ? "on" : ""}" data-a="go:${to}" ${cur ? 'aria-current="page"' : ""}>${icon ? i(icon) : ""}<span class="grow trunc">${label}</span>${n !== "" ? `<span class="n num">${n}</span>` : ""}</button></li>`;
const branch = (sec, view) => `<ul class="branch" aria-label="${sec.label} views">${sec.views.map(([id, l, , b]) => it(`${sec.id}/${id}`, l, "", false, view[0] === id, b || "")).join("")}</ul>`;
const side = () => {
  const { sec, view } = at(), rail = nav() === "rail", key = OS === "apple" ? "⌘" : "Ctrl ", tip = rail ? "Open sidebar" : "Close sidebar";
  return `${nav() === "over" ? '<div class="scrim over" data-a="side"></div>' : ""}<nav class="side glass" aria-label="Main"><i class="mark"></i><button class="ib tgl" data-a="side" aria-expanded="${!rail}" aria-label="${tip}" title="${tip} (${key}B)">${i("PanelLeft")}</button><button class="ws" data-a="open:ws" aria-haspopup="dialog" aria-expanded="${S.open === "ws"}">${shape(ws(), "", desk() ? "ws" : "")}<span class="grow"><b class="trunc">${ws().name}</b><small>${ws().role}</small></span>${i("ChevronsUpDown")}</button><button class="find" data-a="open:find">${i("Search")}<span class="grow">Search or jump to</span><kbd>${key}K</kbd></button>
<ul class="list">${NAV.slice(0, 4).map((n) => it(n.id, n.label, n.icon, n === sec, n === sec && (rail || !n.views.length), n.n && n !== sec ? n.n() : "") + (n === sec && n.views.length && !rail ? `<li>${branch(n, view)}</li>` : "")).join("")}</ul>
<div class="foot">${sec.id === "account" && !rail ? branch(sec, view) : ""}<button class="ws" data-a="open:me" aria-haspopup="dialog" aria-expanded="${S.open === "me"}"><span class="dot">${shape(ME, "me", desk() ? "me" : "")}</span><span class="grow"><b class="trunc">${ME.name}</b><small class="trunc">Confirm your email</small></span>${i("ChevronsUpDown")}</button></div></nav>`;
};
const results = () => {
  const s = S.find.toLowerCase(), hit = (t) => t.toLowerCase().includes(s);
  const g = [["Go to", NAV.flatMap((n) => [{ l: n.label, ic: n.icon, a: `go:${n.id}` }, ...n.views.map((v) => ({ l: `${n.label}: ${v[1]}`, ic: v[2], a: `go:${n.id}/${v[0]}`, deep: 1 }))])], ["Do", [{ l: "New task", ic: "Plus", a: "go:new" }, { l: "Invite someone", ic: "UserPlus", a: "go:members/invites" }, { l: "Switch light and dark", ic: "Moon", a: "dark" }, { l: "Sign out", ic: "LogOut", a: "out" }]], ["Workspaces", S.spaces.map((w, k) => ({ l: w.name, sh: w, a: `ws:${k}` }))], ["Tasks", s ? S.tasks.map((t) => ({ l: t.t, ic: "ListChecks", a: `go:tasks/${t.done ? "done" : t.g === "Upcoming" ? "upcoming" : "all"}`, sub: t.d })) : []]];
  let n = 0; const html = g.map(([h, l]) => { const m = l.filter((x) => (s ? hit(x.l) : !x.deep)); return m.length ? `<div role="group" aria-label="${h}"><p class="lbl">${h}</p>${m.map((x) => { const k = n++; return `<button class="opt ${k === S.at ? "at" : ""}" role="option" id="o${k}" aria-selected="${k === S.at}" tabindex="-1" data-a="${x.a}">${x.sh ? shape(x.sh, "sm") : i(x.ic)}<b class="trunc">${x.l}</b>${x.sub ? `<small class="e">${x.sub}</small>` : ""}</button>`; }).join("")}</div>` : ""; }).join("");
  S.n = n; return html || `<p class="muted" style="padding:24px 14px" role="status">Nothing matches "${S.find.replace(/</g, "&lt;")}".</p>`;
};
const overlay = () => {
  const scrim = (c = "") => `<div class="scrim ${c}" data-a="open:"></div>`, wl = S.spaces.map((s, k) => `<button class="opt" data-a="ws:${k}" ${k === S.ws ? 'aria-current="true"' : ""}>${shape(s)}<span class="grow"><b>${s.name}</b><small>${s.role}</small></span>${k === S.ws ? i("Check") : ""}</button>`).join("");
  if (S.open === "ws") return scrim(desk() ? "clear" : "") + `<div role="dialog" aria-label="Switch workspace" ${desk() ? 'class="pop" style="left:${nav() === "rail" ? 84 : 14}px;top:${nav() === "rail" ? 12 : 72}px;width:272px;transform-origin:30px 0"' : 'class="sheet"'}><p class="lbl">Workspaces</p>${wl}</div>`;
  if (S.open === "me") return scrim("clear") + `<div role="dialog" aria-label="Your account" class="pop" style="left:${nav() === "rail" ? 84 : 14}px;bottom:${nav() === "rail" ? 12 : 74}px;width:236px;transform-origin:30px 100%">${NAV[4].views.map((v) => `<button class="opt" data-a="go:account/${v[0]}">${i(v[2])}${v[1]}</button>`).join("")}<hr><button class="opt" data-a="out">${i("LogOut")}Sign out</button></div>`;
  if (S.open === "secs") return scrim("clear") + `<div role="menu" aria-label="Sections" class="pop" style="left:12px;bottom:116px;width:228px;transform-origin:60px 100%">${NAV.map((n) => `<button class="opt ${n === at().sec ? "at" : ""}" role="menuitem" data-a="go:${n.id}">${i(n.icon)}<b>${n.label}</b></button>`).join("")}</div>`;
  if (S.open === "find") return scrim() + `<div role="dialog" aria-modal="true" aria-label="Search" class="${desk() ? "pal" : "sheet"}"><div class="pin">${i("Search")}<input id="fi" role="combobox" aria-expanded="true" aria-controls="fr" aria-activedescendant="o${S.at}" aria-label="Search or jump to" placeholder="Search or jump to" autocomplete="off" value="${S.find}"><button class="ib phone" style="width:44px;margin-right:-12px" aria-label="Close" data-a="open:">${i("X")}</button></div><div class="res" id="fr" role="listbox" aria-label="Results">${results()}</div></div>`;
  return "";
};

// ---- motion: a spring sampled into linear(), so it runs off the main thread and can be interrupted
const SPRING = `linear(${Array.from({ length: 31 }, (_, k) => { const t = k / 30 * 1.35, z = .74, w = 11, d = w * Math.sqrt(1 - z * z); return k === 30 ? 1 : (1 - Math.exp(-z * w * t) * (Math.cos(d * t) + (z * w / d) * Math.sin(d * t))).toFixed(4); }).join(",")})`;
const seat = (box, el, blob) => { if (!box || !el || !blob) return null; const a = box.getBoundingClientRect(), b = el.getBoundingClientRect(); const r = { x: b.left - a.left + box.scrollLeft, y: b.top - a.top + box.scrollTop, w: b.width, h: b.height }; blob.style.width = r.w + "px"; blob.style.height = r.h + "px"; blob.style.transform = `translate(${r.x}px,${r.y}px)`; blob.style.top = "0"; return r; };
const slide = (el, a, b, ms = 420) => { if (calm || !a || !b || (a.x === b.x && a.y === b.y && a.w === b.w)) return; el.animate([{ transform: `translate(${a.x}px,${a.y}px)`, width: a.w + "px" }, { transform: `translate(${b.x}px,${b.y}px)`, width: b.w + "px" }], { duration: ms, easing: SPRING }); };
let was = {};
const settle = () => {
  const now = { path: raw(), lv: $(".dock")?.dataset.lv }, pill = $(".pill"), cur = pill?.querySelector("[aria-current]"), blob = $(".blob"), mark = $(".mark");
  if (pill && pill.offsetWidth) {
    now.blob = seat(pill, cur, blob); now.pr = pill.getBoundingClientRect();
    if (was.lv && was.lv === now.lv && was.sec === at().sec.id) slide(blob, was.blob, now.blob);
    else if (was.lv && was.lv !== now.lv && !calm) {
      const deep = now.lv === "2";
      if (was.tabs) { const g = document.createElement("div"); g.className = "ghost"; g.inert = true; g.setAttribute("aria-hidden", "true"); g.innerHTML = was.tabs; g.style.width = was.pr.width + "px"; pill.append(g); g.animate([{ opacity: 1 }, { opacity: 0, filter: "blur(4px)" }], { duration: 170, easing: "ease-out", fill: "forwards" }).onfinish = () => g.remove(); }
      pill.animate([{ width: was.pr.width + "px", transform: `translateY(${was.pr.top - now.pr.top}px)` }, { width: now.pr.width + "px", transform: "none" }], { duration: 460, easing: SPRING });
      [...pill.querySelectorAll(":scope>.tab,:scope>.hub")].forEach((t, k) => t.animate([{ opacity: 0, filter: "blur(4px)", transform: `translateX(${deep ? 16 : -16}px) scale(.94)` }, { opacity: getComputedStyle(t).opacity, filter: "none", transform: "none" }], { duration: 300, delay: 26 * k, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
      $(".act")?.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, delay: 60, easing: SPRING, fill: "backwards" });
      const name = $("#cn"); if (deep && name && was.label) { const n = name.getBoundingClientRect(); name.animate([{ transform: `translate(${was.label.left - n.left}px,${was.label.top - n.top}px) scale(.79)`, transformOrigin: "0 0" }, { transform: "none", transformOrigin: "0 0" }], { duration: 460, easing: SPRING }); }
    }
  }
  const sc = $(".side"); if (sc && mark && sc.offsetWidth) { const at2 = [...sc.querySelectorAll("[aria-current=page]")].find((x) => x.offsetWidth); now.mark = seat(sc, at2, mark); if (!at2) mark.style.width = 0; if (was.nav === nav()) slide(mark, was.mark, now.mark, 380); }
  const vs = $(".views"); if (vs) { now.vs = seat(vs, vs.querySelector("[aria-current]"), $(".mark2")); if (was.sec === at().sec.id) slide($(".mark2"), was.vs, now.vs, 380); }
  now.nav = nav(); const cols = getComputedStyle($(".shell") || document.body).gridTemplateColumns;
  if (!calm && was.nav && was.nav !== now.nav) { if (roomy()) $(".shell").animate([{ gridTemplateColumns: was.cols }, { gridTemplateColumns: cols }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" }); else if (now.nav === "over") sc.animate([{ transform: "translateX(-105%)" }, { transform: "none" }], { duration: 420, easing: SPRING }); sc?.querySelectorAll(".grow,kbd,.branch").forEach((x) => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 80, fill: "backwards" })); }
  now.cols = cols;
  now.sec = at().sec.id; was = now;
};
const enterFrom = () => { if (!was.path || was.path === raw()) return ""; const a = at(was.path), b = at(); if (a.sec !== b.sec || !b.view) return "enter"; return b.sec.views.indexOf(b.view) > b.sec.views.indexOf(a.view) ? "enter from-r" : "enter from-l"; };
// the views move into the page when the sidebar is only icons, so they are never more than one tap away
const views = () => { const { sec, view } = at(); return nav() === "rail" && view ? `<div class="vw"><nav class="views" aria-label="${sec.label} views"><i class="mark2"></i>${sec.views.map(([id, l, ic, b]) => `<button data-a="go:${sec.id}/${id}" ${view[0] === id ? 'aria-current="page"' : ""}>${i(ic)}<span>${l}</span>${b ? `<span class="n num">${b}</span>` : ""}</button>`).join("")}</nav></div>` : ""; };
const shell = () => {
  const r = raw(), { sec, view } = at();
  if (r === "new" && !desk()) return `<div class="shell"><main class="page">${form(false)}</main></div>`;
  return `<div class="shell"><a class="skip" href="#main" data-a="skip">Skip to content</a>${side()}<main class="page" id="main" tabindex="-1">${views()}<div class="${enterFrom()}">${pages[sec.id](view?.[0])}</div></main>${dock()}${S.undo === null ? "" : `<div class="toast" role="status"><span class="grow trunc">Done: ${S.tasks[S.undo].t}</span><button data-a="undo">Undo</button></div>`}${r === "new" ? `<div class="scrim" data-a="go:tasks"></div>${form(true)}` : ""}${overlay()}</div>`;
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
const themeFor = (r) => (AUTH.includes(r) ? (LOOK ? HUE : person(r)?.colour ?? 0) : ws().colour);
const lab = () => SHOT ? "" : `<div class="lab"><button data-a="lab" aria-expanded="${!!S.lab}">Prototype</button>${S.lab ? `<div>${[["Bar A: row", "bar:row", S.bar === "row"], ["Bar B: island", "bar:island", S.bar === "island"], ["Light or dark", "dark", 0], ...["apple", "android", "windows", "linux"].map((o) => [o[0].toUpperCase() + o.slice(1), `os:${o}`, OS === o]), ["Loading", "go:loading", 0], ["Sign out", "out", 0], ["Invite link", "seeinvite", 0]].map(([l, a, y]) => `<button data-a="${a}" class="${y ? "y" : ""}">${l}</button>`).join("")}</div>` : ""}</div>`;
function paint() {
  let r = raw(); if (r === "loading") { $("#app").innerHTML = skeleton() + lab(); was = {}; return; }
  if (!S.in && !AUTH.includes(r)) { S.want = r.split("/")[0]; if (S.want === "home") S.want = ""; r = "sign-in"; }
  if (S.in && AUTH.includes(r) && !S.bloom) r = "home";
  const root = document.documentElement; root.style.cssText = tint(themeFor(r)); root.dataset.nav = nav();
  const keep = document.activeElement?.dataset?.a || (document.activeElement?.id && "#" + document.activeElement.id), same = $("#app").dataset.r === r, y = $(".page")?.scrollTop;
  const lbl = $(".pill [aria-current] .tl")?.getBoundingClientRect(), tapped = S.tap && document.contains(S.tap) ? S.tap.querySelector(".tl")?.getBoundingClientRect() : null; if (was) { was.label = tapped || lbl; was.tabs = $(".pill")?.innerHTML; }
  $("#app").innerHTML = (AUTH.includes(r) ? auth(r) : shell()) + lab(); $("#app").dataset.r = r; S.tap = null;
  if (same && $(".page")) $(".page").scrollTop = y;
  if (AUTH.includes(r)) was = {}; else settle();
  const { sec, view } = at(); document.title = (AUTH.includes(r) ? "Sign in" : r === "new" ? "New task" : view ? `${view[1]} · ${sec.label}` : sec.label) + " · " + APP;
  const f = S.open === "find" ? "#fi" : { code: "#otp", "sign-in": desk() ? "#em" : "", name: "#nm", new: "#ti" }[r];
  if (f && $(f)) { $(f).focus(); const e = $(f); e.setSelectionRange && e.type !== "email" && e.setSelectionRange(e.value.length, e.value.length); }
  else if (S.focus) { $(S.focus)?.focus(); S.focus = ""; }
  else if (keep) (keep[0] === "#" ? $(keep) : $(`[data-a="${keep}"]`))?.focus({ preventScroll: true });
}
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
  if (a === "open") { const opener = S.open; S.open = S.open === v ? "" : v; S.find = ""; S.at = 0; S.focus = v ? ".pop button,.sheet .opt" : `[data-a="open:${opener}"]`; render(); }
  if (a === "ws") { S.ws = +v; S.open = ""; render(); }
  if (a === "colour") { ws().colour = +v; render(); }
  if (a === "flip") { S.flip = true; S.focus = ".pill [aria-current]"; render(); }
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
  if (a === "bar") { S.bar = v; S.flip = false; render(); }
  if (a === "skip") { e.preventDefault(); $("#main").focus(); }
});
document.addEventListener("pointerdown", (e) => { if (S.flip && !e.target.closest(".pill,.lab")) { S.flip = false; render(); } });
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
  if (S.open === "secs" && ["ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); const l = [...document.querySelectorAll("[role=menuitem]")]; l[(l.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : l.length - 1)) % l.length].focus(); return; }
  if (e.key === "Escape") { if (S.open) { S.focus = `[data-a="open:${S.open}"]`; S.open = ""; render(); } else if (S.flip) { S.flip = false; render(); } else if (raw() === "new") go("tasks"); }
});
addEventListener("hashchange", render); let wd = nav() + roomy(); addEventListener("resize", () => { if (nav() + roomy() !== wd) { S.over = false; wd = nav() + roomy(); was = {}; paint(); } else { was = {}; settle(); } });
document.documentElement.classList.toggle("calm", LOOK); document.documentElement.dataset.os = OS;
if (q.get("theme") === "dark" || (!q.get("theme") && matchMedia("(prefers-color-scheme:dark)").matches)) document.documentElement.classList.add("dark");
document.fonts.ready.then(() => { was = {}; if ($(".shell")) settle(); });
render();
