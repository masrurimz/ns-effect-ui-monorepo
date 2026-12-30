const $ = (s) => document.querySelector(s);
const i = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const q = new URLSearchParams(location.search);
if (q.get("theme") === "dark" || (!q.get("theme") && matchMedia("(prefers-color-scheme:dark)").matches)) document.documentElement.classList.add("dark");
const APP = "Acme";
const S = {
  in: q.get("in") !== "0", email: "", code: "", err: "", open: "", undo: null, quick: "", compact: false, sent: "", ws: 0, want: "", name: "",
  spaces: [["Studio Ruang", "Chair"], ["Rumah Lestari", "Member"]],
  tasks: [["Send the venue deposit", "High · Events", "Overdue", "Sat, 7:15 AM"], ["Draft the invoice for Studio Ruang", "Finance", "Today", "3:00 PM"], ["Call the plumber", "Home", "Today", "5:00 PM"], ["Book train tickets to Bandung", "Travel", "Upcoming", "Tomorrow"], ["Review the March budget with Sari before the board meeting", "Low · Finance", "Upcoming", "Jan 2"], ["Read the lease", "General", "No date", ""]].map((t, id) => ({ id, t: t[0], m: t[1], g: t[2], d: t[3], done: false })),
};
// One list. Sidebar and pill both read it, so they can never disagree.
const NAV = [
  { id: "tasks", label: "Tasks", icon: "ListChecks", group: "Work", count: () => S.tasks.filter((t) => !t.done).length },
  { id: "charts", label: "Charts", icon: "ChartColumn", group: "Work" },
  { id: "members", label: "Members", icon: "UsersRound", group: "Workspace" },
  { id: "account", label: "Account", icon: "CircleUserRound", group: null, dot: true },
];
const AUTH = ["sign-in", "code", "password", "name", "invite"];
const route = () => location.hash.replace(/^#\/?/, "") || "tasks";
const go = (r) => { S.open = ""; S.err = ""; if (route() === r) render(); else location.hash = "/" + r; };
const desk = () => innerWidth >= 1024;
const ini = (n) => n.split(" ").map((w) => w[0]).join("").slice(0, 2);
const MARK = `<svg class="mk" viewBox="18 14 144 150" aria-hidden="true"><path fill="#fafafa" d="M84.4 23.2Q90 20 95.6 23.2L153.8 56.8Q159.4 60 153.8 63.2L95.6 96.8Q90 100 84.4 96.8L26.2 63.2Q20.6 60 26.2 56.8Z"/><g fill="none" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"><path stroke="#00D492" d="M30.6 91.5L90 126.5L149.4 91.5"/><path stroke="#65ADF1" d="M30.6 118.5L90 153.5L149.4 118.5"/></g></svg>`;
const ART = `<svg class="art" viewBox="0 0 400 520" fill="none" aria-hidden="true"><g stroke-width="1.5" stroke-linejoin="round">${[0,1,2,3,4,5].map((n) => `<path d="M${20} ${130 + n * 42}L200 ${234 + n * 42}L380 ${130 + n * 42}${n ? "" : "L200 26Z"}" stroke="${n === 0 ? "#fafafa" : n < 4 ? "#00D492" : "#65ADF1"}" opacity="${[.55,.6,.4,.24,.4,.2][n]}"/>`).join("")}</g></svg>`;

const page = (id, title, sub, action, body) => `<main class="page" id="main" tabindex="-1"><div class="body"><header>
<button class="scope" data-a="open:ws" aria-haspopup="dialog" aria-label="Workspace: ${S.spaces[S.ws][0]}. Switch workspace"><span class="av">${ini(S.spaces[S.ws][0])}</span><span class="trunc">${S.spaces[S.ws][0]}</span>${i("ChevronsUpDown")}</button>
<div class="head"><div class="grow"><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ""}</div>${action || ""}</div></header>${body}</div></main>`;

const taskRow = (t) => `<div class="row tk ${t.done ? "done" : ""}"><button class="ck" role="checkbox" aria-checked="${t.done}" aria-label="${t.t}" data-a="done:${t.id}">${t.done ? i("Check") : ""}</button><div class="grow"><b>${t.t}</b><small>${t.m}</small></div><span class="due num ${t.g === "Overdue" && !t.done ? "late" : ""}">${t.d}</span></div>`;
const pages = {
  tasks() {
    const open = S.tasks.filter((t) => !t.done), done = S.tasks.filter((t) => t.done);
    const secs = ["Overdue", "Today", "Upcoming", "No date"].map((g) => [g, open.filter((t) => t.g === g)]).concat([["Done", done]]).filter(([, l]) => l.length);
    const pct = Math.round((done.length / S.tasks.length) * 100);
    return page("tasks", "Tasks", `${open.length} open, 1 overdue`, "", `<div class="cols"><div class="stack" style="display:flex;flex-direction:column;gap:22px">
<form class="quick in" data-f="quick">${i("Plus")}<input aria-label="Add a task" placeholder="Add a task" style="margin-left:10px" name="t"><button type="button" class="btn" style="min-height:36px;background:none;margin-right:-8px" data-a="go:new">${i("SlidersHorizontal")}Details</button></form>
${secs.map(([g, l]) => `<section class="sec"><h2 class="${g === "Overdue" ? "late" : ""}">${g}<span class="num">${l.length}</span></h2><div class="card">${l.map(taskRow).join("")}</div></section>`).join("")}</div>
<aside class="wide"><div class="card" style="padding:18px 20px"><p class="muted">Progress</p><p style="font-size:22px;line-height:30px;font-weight:650" class="num">${done.length} of ${S.tasks.length} done</p><div style="height:8px;border-radius:9px;background:var(--secondary);margin-top:12px;overflow:hidden"><div style="height:100%;width:${pct}%;background:var(--primary)"></div></div></div></aside></div>`);
  },
  charts() {
    const d = [[186, 80], [305, 200], [237, 120], [73, 190], [209, 130], [214, 140]], m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
    const bars = (st) => `<svg viewBox="0 0 420 210" role="img" aria-label="Desktop and mobile visitors by month">${[0, 200, 400, 600].map((v) => { const y = 180 - v * .28; return `<path d="M34 ${y}H416" stroke="var(--border)"/><text x="28" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--muted-fg)">${v}</text>`; }).join("")}${d.map(([a, b], k) => { const x = 46 + k * 63; return (st ? `<rect x="${x}" y="${180 - a * .28}" width="38" height="${a * .28}" fill="var(--c1)"/><rect x="${x}" y="${180 - (a + b) * .28}" width="38" height="${b * .28}" rx="3" fill="var(--c2)"/>` : `<rect x="${x}" y="${180 - a * .28}" width="18" height="${a * .28}" rx="3" fill="var(--c1)"/><rect x="${x + 20}" y="${180 - b * .28}" width="18" height="${b * .28}" rx="3" fill="var(--c2)"/>`) + `<text x="${x + 19}" y="198" text-anchor="middle" font-size="11" fill="var(--muted-fg)">${m[k]}</text>`; }).join("")}</svg><div class="leg"><span><i style="background:var(--c1)"></i>Desktop</span><span><i style="background:var(--c2)"></i>Mobile</span></div>`;
    return page("charts", "Charts", "Every chart in the kit, on sample data", "", `<div class="cols even stack"><section class="card ch"><h2>Stacked bar</h2><p class="muted">Visitors by month</p>${bars(1)}</section><section class="card ch"><h2>Grouped bar</h2><p class="muted">Visitors by month</p>${bars(0)}</section></div>`);
  },
  members: () => page("members", "Members", "3 people, 1 invite waiting", "", `<div class="cols stack"><div style="display:flex;flex-direction:column;gap:22px"><div class="card">${[["Dewi Lestari", "dewi@studioruang.id", "Chair"], ["Sari Wulandari", "sari@studioruang.id", "Manager"], ["Bima Pratama", "bima@studioruang.id", "Member"]].map(([n, e, r]) => `<div class="row"><span class="av p">${ini(n)}</span><div class="grow"><b>${n}</b><small class="trunc">${e}</small></div><span class="muted">${r}</span></div>`).join("")}</div>
<section class="sec"><h2>Pending invites</h2><div class="card"><div class="row"><span class="av p">${i("Mail")}</span><div class="grow"><b class="trunc">raka@example.com</b><small>Member</small></div><button class="btn">Revoke</button></div></div></section></div>
<form class="card" style="padding:18px;display:flex;flex-direction:column;gap:14px" data-f="invite"><h2 style="font-size:15px;font-weight:600">Invite someone</h2><div class="f"><label for="ie">Email</label><div class="in"><input id="ie" type="email" placeholder="person@example.com"></div></div><div class="f"><span class="lb">Role</span><button type="button" class="in" style="justify-content:space-between">Member ${i("ChevronDown")}</button></div><button class="btn pri full">Send invite</button></form></div>`),
  account: () => page("account", "Account", "", "", `<div style="max-width:640px;display:flex;flex-direction:column;gap:22px"><section class="card"><div class="row" style="min-height:76px"><span class="av p xl">DL</span><div class="grow"><b>Dewi Lestari</b><small class="trunc">dewi@studioruang.id</small></div></div><div class="row"><span style="color:#b45f06;display:flex">${i("MailWarning")}</span><div class="grow"><b>Confirm your email</b><small>${S.sent || "We sent a link to your inbox"}</small></div><button class="btn" data-a="resend">Resend</button></div></section>
<section class="sec"><h2>Workspaces</h2><div class="card">${S.spaces.map(([n, r], k) => `<button class="row" data-a="ws:${k}" ${k === S.ws ? 'aria-current="true"' : ""}><span class="av ${k ? "b" : ""}">${ini(n)}</span><div class="grow"><b>${n}</b><small>${r}</small></div>${k === S.ws ? i("Check") : ""}</button>`).join("")}</div></section>
<section class="sec"><h2>Settings</h2><div class="card"><div class="row"><div class="grow"><b>Compact list</b><small>Show more tasks at once</small></div><button class="sw" role="switch" aria-checked="${S.compact}" aria-label="Compact list" data-a="compact"></button></div></div></section>
<button class="card row" style="color:var(--destructive);font-weight:600" data-a="out">${i("LogOut")}Sign out</button></div>`),
};
const newForm = (d) => `<form ${d ? 'class="dlg" role="dialog" aria-modal="true" aria-labelledby="nt"' : 'class="body"'} data-f="new"><div class="bar">${d ? "" : `<button type="button" class="ib" aria-label="Close" data-a="go:tasks">${i("X")}</button>`}<h1 id="nt">New task</h1>${d ? `<button type="button" class="ib" aria-label="Close" data-a="go:tasks" style="margin:-10px -12px -10px 0">${i("X")}</button>` : `<button class="btn pri">Create</button>`}</div>
<div class="f"><label for="ti">Title</label><div class="in"><input id="ti" name="t" value="${S.quick}"></div></div><div class="f"><span class="lb">Tag</span><button type="button" class="in" style="justify-content:space-between">General ${i("ChevronDown")}</button></div><div class="f"><span class="lb">Priority</span><button type="button" class="in" style="justify-content:space-between">Normal ${i("ChevronDown")}</button></div><div class="f"><span class="lb">Due date</span><button type="button" class="in" style="justify-content:space-between"><span class="muted">No date</span>${i("CalendarDays")}</button></div>${d ? `<div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-a="go:tasks">Cancel</button><button class="btn pri">Create task</button></div>` : ""}</form>`;

const wsList = () => S.spaces.map(([n, r], k) => `<button class="opt" data-a="ws:${k}" ${k === S.ws ? 'aria-current="true"' : ""}><span class="av ${k ? "b" : ""}">${ini(n)}</span><span><b>${n}</b><small>${r}</small></span>${k === S.ws ? i("Check") : ""}</button>`).join("");
const overlay = () => {
  if (S.open === "ws") return `<div class="scrim" data-a="open:" ${desk() ? 'style="background:none"' : ""}></div><div role="dialog" aria-label="Switch workspace" ${desk() ? 'class="pop" style="left:12px;top:68px"' : 'class="sheet"'}><h2>Workspaces</h2>${wsList()}</div>`;
  if (S.open === "me") return `<div class="scrim" data-a="open:" style="background:none"></div><div role="dialog" aria-label="Your account" class="pop" style="left:12px;bottom:72px"><button class="opt sm" data-a="go:account">${i("CircleUserRound")}Account</button><hr><button class="opt sm" data-a="out">${i("LogOut")}Sign out</button></div>`;
  return "";
};
const item = (n, cur) => `<li><button class="it" data-a="go:${n.id}" ${cur === n.id ? 'aria-current="page"' : ""}>${i(n.icon)}${n.label}${n.count ? `<span class="n num">${n.count()}</span>` : ""}</button></li>`;
const shell = (r) => {
  const cur = r === "new" ? "tasks" : r;
  const side = `<nav class="side" aria-label="Main"><button class="ws" data-a="open:ws" aria-haspopup="dialog" aria-expanded="${S.open === "ws"}"><span class="av">${ini(S.spaces[S.ws][0])}</span><span class="grow"><b class="trunc">${S.spaces[S.ws][0]}</b><small>${S.spaces[S.ws][1]}</small></span>${i("ChevronsUpDown")}</button>
${["Work", "Workspace"].map((g) => `<div class="grp"><h2>${g}</h2><ul>${NAV.filter((n) => n.group === g).map((n) => item(n, cur)).join("")}</ul></div>`).join("")}
<button class="ws foot" data-a="open:me" aria-haspopup="dialog" aria-expanded="${S.open === "me"}" ${cur === "account" ? 'aria-current="page" style="background:var(--card);box-shadow:var(--shadow-sm)"' : ""}><span class="dot"><span class="av p">DL</span></span><span class="grow"><b>Dewi Lestari</b><small class="trunc">Confirm your email</small></span>${i("ChevronsUpDown")}</button></nav>`;
  if (r === "new" && !desk()) return `<div class="shell"><main class="page">${newForm(false)}</main></div>`;
  const pill = `<div class="pill"><nav aria-label="Main">${NAV.map((n) => `<button class="tab" data-a="go:${n.id}" ${cur === n.id ? 'aria-current="page"' : ""}>${n.dot ? `<span class="dot" style="height:20px">${i(n.icon)}</span>` : i(n.icon)}${n.label}</button>`).join("")}</nav><button class="dock" aria-label="New task" data-a="go:new">${i("Plus")}</button></div>`;
  return `<div class="shell"><a class="skip" href="#main" data-a="skip">Skip to content</a>${side}${pages[cur]()}${pill}${S.undo === null ? "" : `<div class="toast" role="status"><span class="grow trunc">Done: ${S.tasks[S.undo].t}</span><button data-a="undo">Undo</button></div>`}${r === "new" ? `<div class="scrim" data-a="go:tasks"></div>${newForm(true)}` : ""}${overlay()}</div>`;
};
const skeleton = () => `<div class="shell" aria-busy="true"><div class="side">${`<div class="sk" style="height:44px;margin:4px 10px"></div>`}${[1, 2, 3].map(() => `<div class="sk" style="height:20px;margin:0 10px;width:60%"></div>`).join("")}</div><main class="page"><div class="body"><div class="sk" style="height:34px;width:140px"></div>${[1, 2, 3].map(() => `<div class="sk" style="height:104px;border-radius:14px"></div>`).join("")}<p role="status" style="position:absolute;opacity:0">Loading</p></div></main></div>`;

const auth = (r) => {
  const inv = r === "invite";
  const say = inv ? ["Sari invited you to Studio Ruang", "You will join as a Member. Sign in with the address the invite was sent to."] : ["Your tasks, your team, one list.", "Add work, set who can see it, and pick it up on any screen."];
  const want = { members: "Sign in to open Members.", charts: "Sign in to open Charts.", account: "Sign in to open your account." }[S.want];
  const why = want ? `<p class="why">${i("Lock")}${want}</p>` : "";
  const err = S.err ? `<p class="err" role="alert" id="er">${S.err}</p>` : "";
  const emailF = (label, ro) => `<div class="f"><label for="em">${label}</label><div class="in ${S.err && !ro ? "bad" : ""}"><input id="em" name="email" type="email" autocomplete="username" placeholder="you@example.com" value="${S.email}" ${S.err ? 'aria-invalid="true" aria-describedby="er"' : ""}></div>${ro ? "" : err}</div>`;
  const to = `<div class="to">${i("Mail")}<span class="grow trunc" style="font-weight:600">${S.email || "dewi@studioruang.id"}</span><button type="button" class="lnk" data-a="go:sign-in">Change</button></div>`;
  const f = {
    "sign-in": () => `<div><h1>Sign in or register</h1><p class="sub">New here? We create your account for you.</p></div>${why}<form data-f="email" style="display:flex;flex-direction:column;gap:16px" novalidate>${emailF("Email")}<button class="btn pri full">Continue</button></form><p class="muted" style="margin-top:-8px;font-size:13px">We send a 6-digit code to this address.</p><div class="or">or</div><button class="btn full" data-a="go:password">${i("KeyRound")}Use a password</button>`,
    code: () => `<div><h1>Check your email</h1><p class="sub">Enter the 6-digit code we just sent.</p></div>${to}<form data-f="code"><label class="otp"><span style="display:none">Code</span>${[0, 1, 2, 3, 4, 5].map((k) => `<span class="${k === S.code.length ? "on" : ""}">${S.code[k] || ""}</span>`).join("")}<input id="otp" aria-label="6-digit code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="${S.code}"></label></form>${err}<p class="muted">No email? Check spam, or <button class="lnk" data-a="resend">send a new code</button>. <span role="status">${S.sent}</span></p>`,
    password: () => `<div><h1>Use your password</h1><p class="sub">For accounts that already have one.</p></div><form data-f="password" style="display:flex;flex-direction:column;gap:16px">${emailF("Email", 1)}<div class="f"><div style="display:flex;justify-content:space-between"><label for="pw">Password</label><button type="button" class="lnk" data-a="go:sign-in">Forgot it?</button></div><div class="in"><input id="pw" type="password" autocomplete="current-password" placeholder="Your password"></div></div><button class="btn pri full">Sign in</button></form><button class="btn full" data-a="go:sign-in">${i("Mail")}Email me a code instead</button>`,
    name: () => `<div><h1>What should we call you?</h1><p class="sub">Your team sees this name on tasks and in Members.</p></div><form data-f="name" style="display:flex;flex-direction:column;gap:16px"><div class="f"><label for="nm">Name</label><div class="in"><input id="nm" autocomplete="name" placeholder="Dewi Lestari"></div></div><button class="btn pri full">Start</button></form>`,
    invite: () => `<div><h1>Join Studio Ruang</h1><p class="sub">Sari Wulandari invited you as a Member.</p></div><div class="to" style="padding-right:16px">${i("Mail")}<span class="grow trunc" style="font-weight:600">raka@example.com</span></div><button class="btn pri full" data-a="invite">Continue as raka@example.com</button><p class="muted" style="font-size:13px;margin-top:-8px">We send a 6-digit code to this address.</p>`,
  }[r]();
  return `<div class="auth"><div class="rail">${ART}<div class="top">${MARK}<div><p class="nm">${APP}</p><p class="ln">${say[0]}</p></div></div><div class="say"><b>${say[0]}</b><p>${say[1]}</p></div></div><main class="fw"><div class="form">${f}</div></main></div>`;
};
function render() {
  let r = route();
  if (r === "loading") { $("#app").innerHTML = skeleton(); return; }
  if (!S.in && !AUTH.includes(r)) { S.want = r; r = "sign-in"; }
  if (S.in && r === "sign-in") r = "tasks";
  const top = $(".page")?.scrollTop, was = $("#app").dataset.r;
  $("#app").innerHTML = AUTH.includes(r) ? auth(r) : shell(r);
  if (was === r && $(".page")) $(".page").scrollTop = top; $("#app").dataset.r = r;
  document.title = (NAV.find((n) => n.id === r)?.label ?? "Sign in") + " · " + APP;
  const foc = { code: "#otp", "sign-in": desk() ? "#em" : "", name: "#nm", new: "#ti" }[r]; if (foc && $(foc)) $(foc).focus();
}
const enter = () => { S.in = true; const w = S.want; S.want = ""; S.code = ""; go(w || "tasks"); };
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]"); if (!b) return; const [a, v] = b.dataset.a.split(":");
  if (a === "go") { S.sent = ""; go(v); }
  if (a === "open") { S.open = S.open === v ? "" : v; render(); if (v) $(".pop button,.sheet button")?.focus(); }
  if (a === "ws") { S.ws = +v; S.open = ""; render(); }
  if (a === "done") { const t = S.tasks[+v]; t.done = !t.done; S.undo = t.done ? t.id : null; render(); }
  if (a === "undo") { S.tasks[S.undo].done = false; S.undo = null; render(); }
  if (a === "compact") { S.compact = !S.compact; render(); }
  if (a === "resend") { S.sent = "Sent. Check your inbox."; render(); }
  if (a === "invite") { S.email = "raka@example.com"; go("code"); }
  if (a === "out") { S.in = false; S.want = ""; go("sign-in"); }
  if (a === "skip") { e.preventDefault(); $("#main").focus(); }
});
document.addEventListener("submit", (e) => {
  e.preventDefault(); const f = e.target.dataset.f, d = new FormData(e.target);
  if (f === "email") { S.email = d.get("email").trim(); S.err = /.+@.+\..+/.test(S.email) ? "" : "Enter an email address, like you@example.com."; if (S.err) { render(); $("#em").focus(); } else go("code"); }
  if (f === "password" || f === "name") enter();
  if (f === "quick" || f === "new") { const t = d.get("t").trim(); if (t) S.tasks.push({ id: S.tasks.length, t, m: "General", g: "No date", d: "", done: false }); f === "new" ? go("tasks") : (render(), $(".quick input").focus()); }
});
document.addEventListener("input", (e) => {
  if (e.target.id !== "otp") return; S.code = e.target.value.replace(/\D/g, "").slice(0, 6);
  if (S.code.length < 6) { S.err = ""; render(); return; }
  if (S.code === "000000") { S.code = ""; S.err = "That code is wrong or has expired."; render(); return; }
  S.code = ""; S.email.startsWith("new") ? go("name") : enter();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (S.open) { S.open = ""; render(); } else if (route() === "new") go("tasks"); } });
addEventListener("hashchange", render);
matchMedia("(min-width:1024px)").addEventListener("change", render);
if (q.get("open")) S.open = q.get("open");
if (q.get("code")) S.code = q.get("code");
if (q.get("err")) S.err = q.get("err");
render();
