import type { Html } from "effect/ui/html";
import { Input as KitInput } from "effect/ui/kit";
import type { InputElement, InputProps } from "effect/ui/kit";

import { cn } from "./cn.ts";

const base =
  "block h-8.5 w-full min-w-0 rounded-md border border-input bg-background px-3 text-[13px] text-foreground shadow-sm outline-none " +
  "transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground " +
  "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 " +
  "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/20 " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 " +
  "[&[readonly]]:bg-muted [&[readonly]]:text-muted-foreground [&[readonly]]:shadow-none " +
  "[&[type=file]]:cursor-pointer [&[type=file]]:pl-0 [&[type=file]]:leading-8 [&[type=file]]:text-muted-foreground " +
  "file:mr-3 file:h-8 file:cursor-pointer file:border-0 file:border-r file:border-solid file:border-input file:bg-muted file:px-3 " +
  "file:text-[13px] file:font-medium file:text-foreground";

const sizes = {
  default: "",
  sm: "h-7 rounded-sm px-2.5 text-xs",
  lg: "h-10 px-3.5 text-sm",
} as const;

export type InputSize = keyof typeof sizes;

interface ClassOption {
  readonly class?: string | undefined;
}

export const inputVariants = (
  options: {
    readonly size?: InputSize | undefined;
    readonly class?: string | undefined;
  } = {}
): string => cn(base, sizes[options.size ?? "default"], options.class);

export const Input = <Msg, R = never>(
  h: { readonly input: InputElement<Msg> },
  options: {
    readonly size?: InputSize | undefined;
    readonly class?: string | undefined;
    readonly element?: InputElement<Msg, R> | undefined;
    readonly props: InputProps;
    readonly onUpdate?:
      | ((event: { readonly value: string }) => NoInfer<Msg> | undefined)
      | undefined;
  }
): InputElement<Msg, R> =>
  KitInput<Msg, R>(h, {
    element: options.element,
    props: options.props,
    onUpdate: options.onUpdate,
  }).class(inputVariants(options));

export const InputGroup = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.div.class(
    cn(
      "border-input bg-background flex h-8.5 w-full items-center rounded-md border shadow-sm",
      "focus-within:border-ring focus-within:ring-ring/20 transition-[border-color,box-shadow] duration-150 focus-within:ring-3",
      "has-[input[aria-invalid=true]]:border-destructive has-[input[data-disabled]]:opacity-50",
      "[&>input]:h-full [&>input]:flex-1 [&>input]:border-0 [&>input]:bg-transparent [&>input]:shadow-none [&>input]:focus-visible:ring-0",
      options.class
    )
  );

export const InputIcon = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span
    .class(
      cn(
        "text-muted-foreground ml-2.5 inline-flex shrink-0 [&_svg]:size-[15px] [&+input]:pl-2",
        options.class
      )
    )
    .attr("aria-hidden", "true");

export const InputAddon = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.span.class(
    cn(
      "bg-muted text-muted-foreground inline-flex shrink-0 items-center self-stretch px-2.5 text-[13px] whitespace-nowrap",
      "first:border-input first:rounded-l-[calc(var(--radius-md)-1px)] first:border-r",
      "last:border-input last:rounded-r-[calc(var(--radius-md)-1px)] last:border-l",
      options.class
    )
  );

export const InputAction = <Msg>(h: Html.H<Msg>, options: ClassOption = {}) =>
  h.button
    .class(
      cn(
        "text-muted-foreground mr-1 inline-flex size-6.5 shrink-0 items-center justify-center rounded-sm",
        "hover:bg-accent hover:text-foreground transition-colors duration-150 [&_svg]:size-[15px]",
        options.class
      )
    )
    .attr("type", "button");
