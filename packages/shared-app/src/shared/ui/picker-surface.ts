export type PickerSurfaceKind = "popover" | "sheet";

export interface PickerCompactInput {
  readonly host: "device" | "web";
  readonly pointer: "coarse" | "fine";
  readonly width: number;
}

export const isCompact = (input: PickerCompactInput): boolean =>
  input.host === "device" || input.width < 768 || input.pointer === "coarse";

export const pickerSurface = (input: PickerCompactInput): PickerSurfaceKind =>
  isCompact(input) ? "sheet" : "popover";

export const sheetDialogClass = (edgeToEdge: boolean): string =>
  edgeToEdge
    ? "ep-sheet rounded-t-[28px] bg-popover p-4 text-popover-foreground shadow-sm"
    : "ep-sheet mx-auto w-full max-w-[640px] rounded-t-[28px] bg-popover p-4 text-popover-foreground shadow-sm";
