import * as Arr from "effect/Array";
import type { Html } from "effect/ui/html";

export interface SegmentedOption {
  readonly id: string;
  readonly label: string;
  readonly value: string;
}

export interface SegmentedControlOptions<Msg> {
  readonly ariaLabel: string;
  readonly class?: string | undefined;
  readonly id?: string | undefined;
  readonly onSelect: (value: string) => Msg;
  readonly options: readonly SegmentedOption[];
  readonly value: string;
}

export const SegmentedControl = <Msg>(
  h: Html.H<Msg>,
  options: SegmentedControlOptions<Msg>
) => {
  const track = h.div
    .attr("role", "group")
    .attr("aria-label", options.ariaLabel)
    .class(`flex flex-row gap-1 rounded-lg bg-secondary ${options.class ?? ""}`)
    .children(
      Arr.map(options.options, (option) => {
        const active = option.value === options.value;

        return h.button
          .key(option.value)
          .id(option.id)
          .attr("type", "button")
          .attr("aria-label", option.label)
          .attr("aria-pressed", active ? "true" : "false")
          .attr("data-active", String(active))
          .class(
            "flex h-11 flex-1 items-center justify-center whitespace-nowrap px-[3px] text-xs font-semibold md:h-9"
          )
          .on("click", options.onSelect(option.value))
          .children(
            h.span
              .class(
                `flex h-9 w-full items-center justify-center rounded-md md:h-7 ${
                  active
                    ? "bg-card text-foreground shadow-sm dark:bg-input"
                    : "text-muted-foreground"
                }`
              )
              .children(option.label)
          );
      })
    );

  return options.id === undefined ? track : track.id(options.id);
};
