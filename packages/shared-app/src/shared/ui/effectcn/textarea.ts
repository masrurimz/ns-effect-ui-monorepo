import type { Html } from "effect/ui/html";

import { cn } from "./cn.ts";
import { inputVariants } from "./input.ts";

const base =
  "h-auto resize-y py-2 leading-5 disabled:cursor-not-allowed disabled:opacity-50";

const sizes = {
  sm: "min-h-14 py-1.5 leading-4",
  default: "min-h-18",
  lg: "min-h-26 py-2.5 leading-6",
} as const;

export type TextareaSize = keyof typeof sizes;

interface TextareaOptions {
  readonly size?: TextareaSize | undefined;

  readonly autoResize?: boolean | undefined;
  readonly class?: string | undefined;
}

export const textareaVariants = (options: TextareaOptions = {}): string =>
  inputVariants({
    size: options.size,
    class: cn(
      base,
      sizes[options.size ?? "default"],
      options.autoResize === true && "field-sizing-content resize-none",
      options.class
    ),
  });

export const Textarea = <Msg>(h: Html.H<Msg>, options: TextareaOptions = {}) =>
  h.textarea.class(textareaVariants(options));
