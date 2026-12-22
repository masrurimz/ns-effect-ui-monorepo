---
name: masonkit
description: MasonKit, the CSS layout engine behind MasonHost on iOS, Android, Windows and Linux. Use when a style or element renders on web but not on a device, when writing CSS or Tailwind classes for the shared app, or when changing packages/ui-nativescript MasonHost or its element mapping.
---

# MasonKit

MasonHost renders every `Html.component` tag as a MasonKit view (`packages/ui-nativescript/src/internal/elements.ts` holds the mapping). MasonKit lays the views out with a Rust CSS engine (taffy), so the web and the phone share one stylesheet. A web-only CSS feature is a device bug.

This repo pins `@triniwiz/nativescript-masonkit@1.0.0-rc.8`. The references are the upstream docs at the `1.0.0-rc.8` tag (commit `a94868aa9b0e`). Newer upstream docs describe features we do not have yet.

Doc links such as `/styling/grid` point to `references/styling/grid.md`.

## Where to look

| Task | Read |
| --- | --- |
| Is a CSS property or value supported, and on which platform | `references/styling/reference.md`, then the page in its last column |
| How a stylesheet, class or `@media` rule reaches a view | `references/styling/index.md` |
| Which tag becomes which view, and what each element supports | `references/elements/index.md`, then the element page |
| Scroll containers, overflow, sticky content | `references/guide/scrolling.md` |
| Taps, input and other events | `references/guide/events.md` |
| A Mason view next to a plain NativeScript view (the crash fallback, the native lab tab) | `references/guide/mixing-views.md` |
| Layout looks wrong and you need to see the computed boxes | `references/guide/diagnostics.md` |
| Windows or Linux desktop hosts | `references/platforms/` |

## Rules for this repo

- Check a property in `reference.md` before you use it in `packages/shared-app` styles or Tailwind classes. Defaults differ from browsers. For example `box-sizing` defaults to `border-box`.
- Inheritance stops at the boundary between Mason views and plain NativeScript views.
- MasonHost rewrites some CSS that MasonKit lacks: `position: fixed` becomes `absolute`, `sticky` becomes `relative`, `dvh` becomes `vh`. Read `packages/ui-nativescript/src/internal/styleValues.ts` before you rely on those values.
- `packages/ui-nativescript` is vendored. Never edit it here. A missing feature is an upstream issue.
- When you update the pinned MasonKit version, copy the docs again from the matching upstream commit and update this file and `PROVENANCE.md`.
