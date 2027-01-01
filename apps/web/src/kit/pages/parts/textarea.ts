import { Textarea } from "@ns-effect-ui/shared/ui/textarea";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { AlignLeft } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const TextareaMessage = UiSchema.TaggedEnum({
  NoteUpdated: { value: Schema.String },
  SpecUpdated: { value: Schema.String },
});

const TextareaModel = Schema.Struct({
  note: Schema.String,
  spec: Schema.String,
});

const TextareaComponent = Html.component({
  message: TextareaMessage,
  model: TextareaModel,
  name: "TextareaSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({
    note: "Roof first, then the kitchen.",
    spec: "",
  }),
  update: {
    NoteUpdated: ($, { value }) => $.evolve({ note: value }),
    SpecUpdated: ($, { value }) => $.evolve({ spec: value }),
  },
  view: (h, model) =>
    h.div.class("flex max-w-md min-w-0 flex-col gap-3").children(
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "textarea-note")
          .children("Note for Pak Asep"),
        Textarea(h, { size: "default" })
          .attr("id", "textarea-note")
          .value(model.note)
          .on("input", ({ value }) => TextareaMessage.NoteUpdated({ value }))
      ),
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "textarea-spec")
          .children("Material spec"),
        Textarea(h, { size: "default" })
          .attr("id", "textarea-spec")
          .attr("placeholder", "Type the brand, size and colour.")
          .value(model.spec)
          .on("input", ({ value }) => TextareaMessage.SpecUpdated({ value }))
      ),
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "textarea-invalid")
          .children("Material spec"),
        Textarea(h, { size: "default" })
          .attr("id", "textarea-invalid")
          .attr("aria-invalid", "true")
          .value("Toko Bangunan Jaya")
          .on("input", (): undefined => undefined),
        h.p
          .class("m-0 text-xs text-destructive")
          .children("Add the size, such as 4 by 6 metres.")
      ),
      h.div.class("flex flex-col gap-1").children(
        h.label
          .class("text-sm leading-snug font-semibold")
          .attr("for", "textarea-disabled")
          .children("Locked spec"),
        Textarea(h, { size: "default" })
          .attr("id", "textarea-disabled")
          .attr("disabled", "")
          .value("Locked by the site office.")
          .on("input", (): undefined => undefined)
      )
    ),
});

const interactive: KitView = (h) =>
  TextareaComponent(h, { key: "textarea-specimen", props: {} });

const sizes: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    Textarea(h, { size: "sm" })
      .attr("aria-label", "Small textarea")
      .value("Small")
      .on("input", (): undefined => undefined),
    Textarea(h, { size: "default" })
      .attr("aria-label", "Default textarea")
      .value("Default")
      .on("input", (): undefined => undefined),
    Textarea(h, { size: "lg" })
      .attr("aria-label", "Large textarea")
      .value("Larger")
      .on("input", (): undefined => undefined),
    Textarea(h, { size: "row" })
      .attr("aria-label", "Row textarea")
      .value("One line in a row")
      .on("input", (): undefined => undefined),
    Textarea(h, { size: "hero" })
      .attr("aria-label", "Hero textarea")
      .value("IDR 12.500.000")
      .on("input", (): undefined => undefined)
  );

const autoResize: KitView = (h) =>
  h.div.class("max-w-md min-w-0 flex flex-col gap-3").children(
    Textarea(h, { autoResize: true, size: "default" })
      .attr("aria-label", "Growing note")
      .attr("placeholder", "Type a long note and the box grows.")
      .value("Roof first, then the kitchen, then the paint.")
      .on("input", (): undefined => undefined)
  );

const cover: KitView = (h) =>
  Textarea(h, { size: "default" })
    .attr("aria-label", "Note for Pak Asep")
    .value("Roof first, then the kitchen.")
    .on("input", (): undefined => undefined);

export const textareaPage: PartPage = {
  cover,
  files: ["textarea"],
  group: "Inputs",
  icon: AlignLeft,
  id: "textarea",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Type to see the text stay. Empty, invalid and disabled are shown too.",
      title: "Interactive",
      view: interactive,
    },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "autoResize", title: "Grows with text", view: autoResize },
  ],
  summary: "A few lines of text.",
  title: "Textarea",
  usage: [
    {
      good: true,
      text: "A label above the box, with the help under it.",
      view: (h) =>
        h.div.class("max-w-md min-w-0 flex flex-col gap-1").children(
          h.label
            .class("text-sm leading-snug font-semibold")
            .attr("for", "textarea-usage-good")
            .children("Note for Pak Asep"),
          Textarea(h, { size: "default" })
            .attr("id", "textarea-usage-good")
            .value("Roof first, then the kitchen.")
            .on("input", (): undefined => undefined)
        ),
    },
    {
      good: false,
      text: "A box with no label is a mystery.",
      view: (h) =>
        Textarea(h, { size: "default" })
          .attr("aria-label", "Note")
          .value("Roof first, then the kitchen.")
          .on("input", (): undefined => undefined),
    },
  ],
};
