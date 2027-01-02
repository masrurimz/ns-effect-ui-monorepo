import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";

/** Made on each call: the phone adds `Intl` only after this file has loaded. */
export const formatIdr = (amount: number): string => {
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(amount);

  return `IDR ${formatted}`;
};

/** The plain digit string behind typed money text: digits only, no leading zeros. */
export const digitsOnly = (value: string): string =>
  Str.replace(Str.replace(value, /\D/gu, ""), /^0+(?=\d)/u, "");

/** Whole rupiah as typed money shows it: `12500000` as `12.500.000`. */
export const groupDigits = (digits: string): string =>
  Str.replace(digitsOnly(digits), /\B(?=(?:\d{3})+(?!\d))/gu, ".");

/** A big amount in words, so a missed zero shows: `240000000` as `240 million`. */
export const idrAmountWords = (digits: string): string => {
  const plain = digitsOnly(digits);

  if (plain === "") {
    return "";
  }

  const amount = Number(plain);

  const units = [
    { scale: 1_000_000_000_000, word: "trillion" },
    { scale: 1_000_000_000, word: "billion" },
    { scale: 1_000_000, word: "million" },
    { scale: 1000, word: "thousand" },
  ];

  const unit = Option.getOrUndefined(
    Arr.findFirst(units, ({ scale }) => amount >= scale)
  );

  if (unit === undefined) {
    return plain;
  }

  const scaled = new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 1,
  }).format(amount / unit.scale);

  return `${scaled} ${unit.word}`;
};

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
