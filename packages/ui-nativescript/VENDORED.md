# Vendored: @effect/ui-nativescript

- Source repo: https://github.com/nstudio/effect
- Branch: feat/ui-nativescript-postcss
- Commit: 8902a9e1510c7c0afff18dba93cd4d8e5775c13e
- Vendored: 2026-12-07
- Delete this folder when @effect/ui-nativescript is published.

## Local patches
- `package.json`: Dependency pins only. `@nativescript/core` `~9.1.3` to `~9.2.2`, `@nativescript/tailwind` `4.0.10` to `4.3.0`, `@triniwiz/nativescript-masonkit` `1.0.0-beta.135` to `1.0.0-rc.11`, `effect` `^4.2.1` to `^4.2.2`, `@types/node` `^26.6.11` to `^26.6.12`, `postcss` `^8.5.33` to `^8.5.35`, so the vendored host typechecks against the versions the apps ship. `apps/mobile` carries `1.0.0-rc.11` too. Two early Android `pickers` failures at the composer step on `rc.11` were not reproduced in later rounds and their cause is unknown. One session reached the successful `Task Title` fill 18 times on the `rc.11` APK (3 full `pickers` runs). A later round on a fresh stack per run passed `pickers` in full 5 times in light mode and once in dark mode, plus `create-task` twice standalone. The PR body carries the run table.
- `src/internal/svg.ts`: Carry the SVG path parser locally (`PATH_MOVE` to `PATH_CLOSE`, `pathCommands`, arc to cubic conversion). Upstream issue: `@triniwiz/nativescript-masonkit` removed its `svg-path-commands.js` subpath between `1.0.0-beta.135` and the `1.0.0-rc` line, so the host no longer imports it. The parser is the `1.0.0-beta.135` module this file already imported, transcribed unchanged in behaviour.
- `test/MasonPostcss.test.ts`: Expect `gap: calc(var(--spacing) * 4)` instead of a resolved number. Upstream issue: `@nativescript/tailwind` 4.3.0 keeps the `gap` declaration the 4.0.10 pin deleted for the restore step, so the spacing calc reaches MasonKit (which resolves `var(--spacing)`, emitted as a unitless number) as it already does for `padding`.
- `src/internal/inputNative.ts`, `src/internal/platform.ts`, `src/internal/platformKit.ts`: Focus an Android text input and show the keyboard when its padding is tapped. Upstream issue: MasonKit lays the native `EditText` out inside the padding, so a padded search field ignored taps on its icon side.

- `src/MasonHost.ts`, `src/NativeScriptHost.ts`: Add `RunOptions.onPage` before native view creation. Upstream issue: each host `run` owns its `Page` but does not expose it before native view creation, so apps cannot configure Android inset handling before the `Page` applies system bar padding.
- `src/internal/sheet.ts`: Enable edge-to-edge on Android sheet dialog windows. Upstream issue: NativeScript enables edge-to-edge for fullscreen modals only. Sheets use non-fullscreen dialog windows, so their backgrounds stop above the gesture navigation area.
- `src/internal/sheet.ts`, `src/internal/platform.ts`: Dim behind Android sheet dialog windows (`FLAG_DIM_BEHIND`, dimAmount 0.52, matching the modal scrim in `src/internal/dialog.ts`). Upstream issue: the sheet window sets a transparent background and never requests window dimming, so the page behind a sheet renders at full brightness with no separation from the sheet surface.
