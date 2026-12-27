# Pickers: Select, Combobox, DateTime

Status: implemented. `PickerSelect`, `PickerCombobox` and `PickerDateTime` in `shared/ui/` each render a field trigger plus one of two surfaces. The task composer uses all three, and the members page uses the select for the invite role.

## Surface rule

`pickerSurface({ host, width, pointer })` in `shared/ui/picker-surface.ts` returns one of two surfaces:

| Surface | When | Rendering |
| --- | --- | --- |
| `popover` | Web, width at least 768, fine pointer | Kit top-layer anchored popup |
| `sheet` | Device host, coarse pointer, or width below 768 | Native `<dialog data-presentation="sheet">` modal |

## Sheet design

The sheet itself is the card surface. There is no grey panel with a second card inside it, and no separator lines between rows.

- Header: a drag handle centred at the top, the close button on the left, the title centred, and an empty slot on the right. The due-date sheet puts its save check mark in the right slot. Picking a row in Priority or Tag picks and closes, through the same pick handlers the popover uses.
- Rows are 52px tall with 16px horizontal padding. The selected row is bold on the secondary fill with a check mark at the right.
- Tag search and list share the sheet surface. The search field is a secondary-filled field. Typing a new tag offers it as an ordinary "Add … as a new tag" row with a plus icon.
- Due date shows Today, Tomorrow and Next week shortcut chips first, then the calendar, then the time as a pill on a Time row, then Remove due date when a value exists. There is no typed date box on the sheet. The header check mark saves the draft, with the accessible name "Due date Done". Shortcuts are computed in the picker's time zone from the current instant, so the day boundary follows that zone.
- On web phone widths the sheet floats: an 8px inset on the sides and bottom, fully rounded corners, capped at 640px wide. On a device host it stays docked to the bottom edge, edge to edge, with radius on the top corners only and the bottom inset compensation the device padding already applied. The scrim is a flat 32% black with no blur.
- Swipe down on web closes the sheet. `SheetDialog` mounts the kit `Swipe.TrackSwipe` for the down direction on the dialog and maps a dismissed swipe to the same cancel message the close button and the native cancel event send. A short drag reports cancelled and sends nothing. The tag list carries `data-swipe-ignore`, and interactive elements never start a swipe, so list scrolling is not fought. A reduced-motion media query removes the drag transform. Device hosts get no swipe mount and keep the native sheet gesture.
- The kit `Drawer` is not used for these sheets. Drawer replaces the native dialog with portal and popup divs, which would drop the device native sheet and its gesture. `Swipe.TrackSwipe` on the existing dialog reuses the kit axis lock and dismissal thresholds without that replacement.

## Popover design

The desktop popover keeps its behaviour: anchored kit popup, typed date input in the field, Time field, and Clear date, Cancel and Done actions. It gains the same date shortcut chips and the same "Add … as a new tag" row wording so one journey serves both surfaces. There are no nested cards in either surface.

## MasonKit gaps per picker

| Picker | Gap on device |
| --- | --- |
| Select | No anchored positioning (`TrackPosition` does not run). The sheet avoids it. No keydown on iOS/Android, so picking is tap only. |
| Combobox | Search input under the phone keyboard is the known risk. The sheet list scrolls inside a capped region. |
| DatePicker, DateField, TimeField, Calendar | Calendar cells are buttons, so tap picking works in principle. The sheet has no typed date input, so no device keyboard is needed for the date. The time pill is a text input and needs a keyboard MasonHost may not deliver on iOS/Android. Date validation (rejecting 31/02) is kit behaviour and runs wherever the kit mount runs. |
| All popups | `position: fixed` becomes `absolute`, `z-index` orders siblings only, and ancestor `overflow` clips in-flow popups. Transitions do not animate. Swipe mounts do not run on device hosts. |

## Verification

- `picker-surface.test.ts` covers the surface table, the sheet classes, and the swipe-to-message mapping: a dismissed downward swipe sends the cancel message, a cancelled short drag and an upward dismissal send nothing.
- `picker-date-time.test.ts` covers due-date draft conversion and the shortcut dates across time zone day boundaries.
- The `pickers` journey signs in, adds a tag from the tag picker, picks priority and tag on a second task, sets a due date through the Today shortcut, reloads, and reads the stored values from Postgres. It runs at phone and desktop widths.
- `websweep.ts` checks sheet bounds at phone, coarse tablet and desktop widths.
- Native and desktop hosts are not driven. Android and iOS are build-only in CI.

## Open questions

- Wire `onShortcut` at the composer so a shortcut that crosses into another month also moves the calendar month. Until then a shortcut sets the draft date and the calendar month follows on the next manual navigation.
- Whether desktop hosts should use the popover surface with tap-only navigation or the sheet.
