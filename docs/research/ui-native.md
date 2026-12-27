# `@effect/ui-native` compared with our phone host

Reviewed 2026-12-27 against `@effect/ui-native` 4.2.2. The weekly `Vendored drift` run fails when a new minor version is published, so this page gets another look.

## Decision

Stay on NativeScript and MasonKit. One screen in `packages/shared-app` runs on the web and on phones, and `@effect/ui-native` would need a second view for each screen.

|  | `packages/ui-nativescript` (ours) | `@effect/ui-native` |
| --- | --- | --- |
| Built on | NativeScript and MasonKit | React Native, with the React renderer replaced |
| Maintained by | nstudio, copied here | The Effect team |
| Status | Six draft PRs, [on hold](https://github.com/Effect-TS/effect/pull/11652#issuecomment-7471617075) until the Effect UI core API is stable | In the Effect repo and on npm |
| Elements | `h.div`, `h.button`, `h.input`, as on the web | `h.view`, `h.text` and native controls |
| Styles | Tailwind and CSS | React Native style objects |
| Shared with the web | Logic and views | Logic only |

## Facts to know before a switch

- The web app does not change. Server rendering belongs to `effect/ui/html` (`HtmlServer`, `HtmlHydrate`), and `@effect/ui-native` has no part in it.
- Components, messages, queries and commands use the same `effect/ui` core on both. We have not tried to move a screen, so the amount of shared code is an estimate.
- [Weft](https://weft.kndwin.dev/platforms/native.md) shares style recipes between the web and `@effect/ui-native`. On the review date, only its Button had a native version.

## When to look again

- The NativeScript PRs close without a merge.
- A phone release is planned. Build the task list and the task form in `@effect/ui-native` first, then compare shared code, scrolling, typing and sheets on Android and iOS.
- Weft, or a similar project, covers the form controls and sheets this app uses.
