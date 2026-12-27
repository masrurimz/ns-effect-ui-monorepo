import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";

const base =
  "inline-flex h-5 min-w-5 items-center justify-center gap-0.5 rounded-xs border border-border bg-muted px-1 " +
  "font-mono text-[11px] leading-none font-medium text-muted-foreground shadow-[inset_0_-1px_0_var(--border)] select-none";

const sizes = {
  sm: "h-4.5 min-w-4.5 px-0.5 text-[10px]",
  default: "",
  lg: "h-6 min-w-6 px-1.5 text-xs",
} as const;

export type KbdSize = keyof typeof sizes;

export const kbdVariants = (
  options: {
    readonly size?: KbdSize | undefined;
    readonly class?: string | undefined;
  } = {}
): string => cn(base, sizes[options.size ?? "default"], options.class);

export const Kbd = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly size?: KbdSize | undefined;
    readonly class?: string | undefined;
  } = {}
) => h.kbd.class(kbdVariants(options));

export const KbdGroup = <Msg>(
  h: Html.H<Msg>,
  keys: readonly string[],
  options: {
    readonly size?: KbdSize | undefined;
    readonly class?: string | undefined;
  } = {}
) =>
  h.span
    .class(cn("inline-flex items-center gap-1", options.class))
    .children(
      ...Arr.map(keys, (key) => Kbd(h, { size: options.size }).children(key))
    );
