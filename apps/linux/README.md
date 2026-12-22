# Tasks for Linux

Runs the shared `App` (`@ns-effect-ui/shared`) natively on Linux GTK4 with zero WebViews and zero Electron.

## Option 1: Standalone Node-API Host (`@nativescript/linux-napi`)

Runs directly under Node.js 18+ on Linux x64/arm64 (requires GTK 4 system libraries) using `LinuxHost`. The host must run on Node, not Bun. Bun 1.5 lacks `uv_poll_init`, which `@nativescript/linux-napi` calls to attach GLib to the event loop, so the process aborts under Bun (oven-sh/bun#18546). `bun run linux` is only the launcher; it starts the app with Node.

```bash
 bun install
 bun run linux
```

## Option 2: Full NativeScript Linux GTK4 App (`@nativescript/linux` + MasonKit)

`@triniwiz/nativescript-masonkit` ships native Linux (`index.linux.js` + `libmasonkit.so`) support alongside `@nativescript/linux`:

```bash
cd apps/mobile
ns platform add linux
ns run linux --no-hmr
```
