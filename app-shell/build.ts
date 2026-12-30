import * as L from "/home/zahid/work/labs/ns-effect-ui/packages/shared-app/node_modules/lucide";

const names = ["FolderKanban","LayoutDashboard","SquareKanban","ChartGantt","Wallet","ReceiptText","ShieldCheck","MonitorSmartphone","Bell","Palette","FileText","Store","Files","ChevronLeft","PanelLeft","House","ListChecks","Sun","CalendarDays","Layers","CircleCheck","ChartColumn","ChartLine","ChartPie","UsersRound","Mail","CircleUserRound","SlidersHorizontal","Search","CornerLeftUp","ChevronsUpDown","ChevronDown","ChevronRight","Plus","UserPlus","Check","X","LogOut","KeyRound","MailWarning","Lock","Moon","ArrowLeft"] as const;
const icons = Object.fromEntries(names.map((n) => {
  const node = (L as any)[n];
  if (!node) throw new Error(n);
  return [n, node.map(([t, a]: any) => `<${t} ${Object.entries(a).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ")}/>`).join("")];
}));
const dir = import.meta.dir;
const font = Buffer.from(await Bun.file(`${dir}/inter.woff2`).arrayBuffer()).toString("base64");
const roboto = Buffer.from(await Bun.file(`${dir}/roboto.woff2`).arrayBuffer()).toString("base64");
const css = await Bun.file(`${dir}/proto.css`).text();
const js = await Bun.file(`${dir}/proto.js`).text();
await Bun.write(`${dir}/index.html`, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>App shell prototype</title><style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:100 900}@font-face{font-family:Roboto;src:url(data:font/woff2;base64,${roboto}) format("woff2");font-weight:100 900}${css}</style></head><body><div id="app"></div><script>const ICONS=${JSON.stringify(icons)};${js}</script></body></html>`);
console.log("built");
