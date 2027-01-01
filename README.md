# App shell prototypes

Throwaway designs, kept so any round can be reopened. Nothing here ships. This branch shares no history with `main` and is never merged.

Open `app-shell/index.html` in a browser. It is one file and needs no server. Pictures are in `app-shell/pictures/`.

| Round | Tag | What it tried |
|---|---|---|
| 1 | `app-shell-r1` | Floating tabs, flat sidebar, sign-in by email code |
| 2 | `app-shell-r2` | Bottom bar with two levels, workspace colour, petals |
| 3 | `app-shell-r3` | Calmer surfaces, one sign-in for any app |
| 4 | `app-shell-r4` | Sidebar that closes, tablet and landscape, one accent per platform |
| 5 | `app-shell-r5` | Spaces that each have their own menu, three levels, layered surfaces, two-line sidebar rows, squircle New button |
| 6 | `app-shell-r6` | Closed sidebar opens the current section in place, so every level shows. Compared with a page strip, a swapped menu and a fly-out |
| 7 | `app-shell-r7` | Closed sidebar shows the open section as stacked layers, parents behind and the current page in front. Checked by `marks.ts` |
| 8 | `app-shell-r8` | The approved look. Sidebar levels take two quiet colour steps and one big one for the current page. The phone tabs overlap a bottom row in the sidebar colour, and the page rounds off above it. Checked by `steps.ts` and `toast.ts` |

To bring a round back:

```sh
git fetch origin tag app-shell-r2
git show app-shell-r2:app-shell/index.html > /tmp/r2.html
```

Address options from round 4 on: `?os=apple|android|windows|linux`, `?side=closed`, `?theme=dark`, `?colour=0` to `7`, `?app=clinic|shop|plain`, and `?in=0` for sign-in. Round 6 adds `?side=closed&rail=unfold|strip|swap|flyout`.

`build.ts` makes `index.html` from `proto.css` and `proto.js`. `shots.ts` captures and checks every screen. Both import packages from `~/work/labs/ns-effect-ui`.

## Wireframes

`wireframes/collapsed-sidebar/` holds four ideas for the closed sidebar on a nested page, drawn after round 6 (tag `collapsed-wireframes`). Open `wire.html`.

## Forms

`forms/` holds the form design boards. Rebuild them with `bun forms/build.ts <path to ns-effect-ui>`. It writes `forms/index.html` and `forms/pictures/`.

- `0-original-and-today.png`: the round 8 prototype next to the live app on 2026-12-31.
- `1-new-task.png`: three takes on New task.
- `2-other-forms.png`: the recommended take on Add invoice, New project, Task and errors.
- `3-missing-forms.png`: forms the app does not have yet.
- `4-desktop.png`: the same forms on a wide screen.

Round 2 is `bun forms/round-2.ts <path to ns-effect-ui>`. It writes `forms/round-2.html` and these pictures.

- `5-floating-button.png`: the floating main button over a slim bar, scrolled to the end, and with the keyboard open.
- `6-compact-forms.png`: single-line rows on Add invoice, New project, Task and errors.
- `7-form-types.png`: long form in sections, check and send, lines with a total, pick one thing.

Round 13, `bun forms/round-3.ts`: big first value plus one card of labelled fields, three mixes, every form, tablet and desktop.

Round 14, `bun forms/round-4.ts`: approved direction A with the floating button, every field state, whole-form states, four system looks.

- Round 5 boards (`bun forms/round-5.ts`): density, helper text and grouped inputs, richer selectors.

- Round 6 boards (`bun forms/round-6.ts`): Samsung One UI ideas, rows near the thumb, sideways phone, folded phone, tablet pop-up.

- Round 7 boards (`bun forms/round-7.ts`): big field that looks typeable, the real Alkhidmah Digital profile, booking and maktab place forms, lists, dense desktop.

- Round 8 boards (`bun forms/round-8.ts`): filters, search, step tabs, sidebar on forms, actions above the keyboard.

- Round 9 boards (`bun forms/round-9.ts`): calmer filter, step icons, step panel shade, one glass action group.

- Round 10 boards (`bun forms/round-10.ts`): connected steps, filter search loading.

- Round 11 boards (`bun forms/round-11.ts`): drill-down, conditional and advanced filters, saved views, roomy desktop steps, floating button back.

- Round 12 boards (`bun forms/round-12.ts`): split filter search, steps straight on the panel, Back joined to the floating button, real pill shape.

- Round 13 boards (`bun forms/round-13.ts`): list card with eyebrow, figure and actions.

- Round 14 boards (`bun forms/round-14.ts`): blur on the bottom bar only, date and time sheet.

- Round 15 boards (`bun forms/round-15.ts`): blur halo centred on the pill, scrolling date sheet.
- Round 16 boards (`bun forms/round-16.ts`): small rounded pill halo, date and time wheels with presets.
- Round 17 board (`bun forms/round-17.ts`): one picker, the form chooses the wheels.
- Round 18 boards (`bun forms/round-18.ts`): desktop date and time panel options and states.
- Round 19 boards (`bun forms/round-19.ts`): desktop panel granularity, hour and minute columns.

- Round 20 boards (`bun forms/round-20.ts <repo> <now.png> <screens dir>`): kit gallery layouts, pages, phone and dark.

- Round 21 boards (`bun forms/round-21.ts <repo>`): kit gallery levels, parts to blocks to examples.
- Round 22 boards: the gallery in the real app shell. Apply `forms/round-22-menu.patch` to a copy of main (e17b396), start it, then `bun forms/round-22.ts <repo> <app url>`.
