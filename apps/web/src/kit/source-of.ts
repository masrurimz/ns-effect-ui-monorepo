import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Str from "effect/String";

/**
 * Cuts the top-level `const <name>` statement out of formatted source, without a leading `export`
 * word. Formatted source closes a statement at the start of a line, so no parser is needed. Returns
 * "" when there is no such const.
 */
export const sourceOf = (source: string, name: string): string => {
  const lines = Str.split(source, "\n");

  const opening = new RegExp(`^(?:export )?const ${name}\\b`, "u");

  const start = Option.getOrUndefined(
    Arr.findFirstIndex(lines, (line) => opening.test(line))
  );

  if (start === undefined) {
    return "";
  }

  const rest = Arr.drop(lines, start);

  const end = Option.getOrUndefined(
    Arr.findFirstIndex(rest, (line) => /^\S.*;$/u.test(line))
  );

  const statement = Arr.join(
    end === undefined ? rest : Arr.take(rest, end + 1),
    "\n"
  );

  return Str.replace(/^export /u, "")(statement);
};
