import * as Arr from "effect/Array";
import { twMerge } from "tailwind-merge";

export const cn = (
  ...classes: readonly (string | false | null | undefined)[]
): string => twMerge(Arr.join(Arr.filter(classes, Boolean), " "));
