# Vendored: @effect/ui-nativescript

- Source repo: https://github.com/nstudio/effect
- Branch: feat/ui-nativescript-postcss
- Commit: 8902a9e1510c7c0afff18dba93cd4d8e5775c13e
- Vendored: 2026-12-07
- Delete this folder when @effect/ui-nativescript is published.

## Local patches
- `src/internal/inputNative.ts`, `src/internal/platform.ts`, `src/internal/platformKit.ts`: Focus an Android text input and show the keyboard when its padding is tapped. Upstream issue: MasonKit lays the native `EditText` out inside the padding, so a padded search field ignored taps on its icon side.

- `src/MasonHost.ts`, `src/NativeScriptHost.ts`: Add `RunOptions.onPage` before native view creation. Upstream issue: each host `run` owns its `Page` but does not expose it before native view creation, so apps cannot configure Android inset handling before the `Page` applies system bar padding.
- `src/internal/sheet.ts`: Enable edge-to-edge on Android sheet dialog windows. Upstream issue: NativeScript enables edge-to-edge for fullscreen modals only. Sheets use non-fullscreen dialog windows, so their backgrounds stop above the gesture navigation area.
- `src/internal/sheet.ts`, `src/internal/platform.ts`: Dim behind Android sheet dialog windows (`FLAG_DIM_BEHIND`, dimAmount 0.52, matching the modal scrim in `src/internal/dialog.ts`). Upstream issue: the sheet window sets a transparent background and never requests window dimming, so the page behind a sheet renders at full brightness with no separation from the sheet surface.
