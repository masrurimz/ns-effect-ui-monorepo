# Android bench

This guide runs the NativeScript Android performance bench with adb. It does not build an APK. CI builds the APK because local builds need Java.

## Prerequisites

- Android emulator or device visible to adb.
- The debug APK built by CI, for example `android-apk/app.apk`.
- Bun 1.5.0 and the workspace dependencies installed.

## Launching one bench mode

The app reads the `benchMode` launch intent extra in `apps/mobile/src/main.ts`. A normal launch without that extra mounts the sample app.

```sh
adb shell am start -W -n org.nativescript.effectui/com.tns.NativeScriptActivity -e benchMode rows
```

Replace `rows` with one of these values.

- `rows` mounts 500 plain rows and reports M2.
- `list` mounts the same rows through the vendored virtual list and reports M2v.
- `update` mounts 500 plain rows and reports 20 M3 samples for one row text change.
- `vlist` mounts 1,000 rows of one to three text lines through the kit `VirtualList` and the native list mount in `apps/mobile/src/virtual-list/`. It reports M2k, 20 M4 samples and M6, then prepends 20 rows. It stays on screen afterwards, so you can swipe it by hand.
- `vdash` first mounts 600 cards in a two-column CSS grid through the kit `VirtualList`, then a dashboard: a summary card before a list of four sections with sticky headers. It reports checks only, and the dashboard stays on screen afterwards.

## Running the bench

```sh
bun scripts/bench-android.ts --apk android-apk/app.apk --runs 5 --out bench.json
```

The runner installs the APK with adb, starts each mode, reads `BENCH_RESULT` and `BENCH_CHECK` lines from logcat, adds M1 from `am start -W`, adds M5 from `dumpsys meminfo`, and writes `bench.json`. It fails when any `BENCH_CHECK` reports `"ok": false`.

`bench.json` gives each metric a median per mode, under `modes`. M1 and M5 are measured on every launch, so they have one median for each of the five modes. Each mode mounts different content before its first frame, and one median across all of them would hide a slow mode.

## Metrics

- M1 is total app start time in milliseconds from `am start -W`.
- M2 is mount time for 500 plain rows in milliseconds. The app measures from mount start to the next animation frame.
- M2v is mount time for the same rows through the virtual list in milliseconds.
- M2k is mount time for the 1,000-row kit `VirtualList` in milliseconds.
- M3 is time in milliseconds from one row text message to the next animation frame.
- M4 is time in milliseconds from a `scrollTo` request for row N to the list reporting row N as its first visible row. The bench jumps to rows 47, 94 and so on up to 940.
- M5 is total PSS in MB from `dumpsys meminfo`.
- M6 is the most list rows mounted at once during the jumps, as a count.
- M7 counts the reports in `vdash` that name another first row while the list settles after the summary card grows. Each one is a frame where rows above were measured and the row on screen sat a few pixels low before the list corrected it. Zero is the goal; the web list corrects before paint, and the native list one frame later.

## Checks

`vlist` writes one `BENCH_CHECK` per claim:

- `first-window` passes when the list reports its first visible rows after mounting.
- `jump-N` passes when a `scrollTo` for row N lands with row N first.
- `prepend-keeps-row` passes when the row on screen stays first after 20 rows are added above it.
- `windowed` passes when M6 stays at 60 rows or fewer.

`vdash` writes these checks:

- `grid-lanes` passes when a `scrollTo` for card 101 lands with card 100 first, so the two cards of one grid row count as one row.
- `grid-windowed` passes when 80 cards or fewer are mounted after the jump.
- `dashboard-jump` passes when a `scrollTo` for row 100 of section 2 lands with that row first.
- `content-before-keeps-row` passes when that row is first once the list settles after the summary card above it grows by 200 px.
- `sticky-mounted` passes when the header of section 2 is still mounted while rows far below it are on screen. Whether it is pinned to the top needs a screenshot.

## No device

If no device is available or the app is not installed, the runner exits with a message instead of writing partial results.
