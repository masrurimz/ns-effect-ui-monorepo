import { Card, CardContent } from "@ns-effect-ui/shared/ui/card";
import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import KitUsage from "virtual:kit-usage";

import { kitPages } from "./catalog.ts";
import { DesktopFrame, frameSrc, PhoneFrame } from "./device-frame.ts";
import { linksFor } from "./kit-links.ts";
import type { ExamplePage, ExampleStep } from "./kit-page.ts";
import { Header, PageLinks } from "./page-parts.ts";
import { pageSource } from "./page-source.ts";
import { Segments } from "./segments.ts";

const views = ["steps", "try-it", "code"] as const;

type ExampleViewKind = (typeof views)[number];

const ExampleViewSchema = Schema.Literals(views);

const viewLabels: Readonly<Record<ExampleViewKind, string>> = {
  code: "Code",
  "try-it": "Try it",
  steps: "Steps",
};

const ExampleMessageSchema = UiSchema.TaggedEnum({
  StepPicked: { index: Schema.Int },
  ViewPicked: { view: ExampleViewSchema },
});

const ExampleModelSchema = Schema.Struct({
  index: Schema.Int,
  view: ExampleViewSchema,
});

const StepHeading = <Msg>(h: Html.H<Msg>, index: number, step: ExampleStep) =>
  h.div
    .class("flex min-w-0 items-center gap-2.5")
    .children(
      h.span
        .class(
          "flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand-soft-foreground"
        )
        .children(String(index + 1)),
      h.h3.class("m-0 text-base font-semibold").children(step.title)
    );

const StepFrame = <Msg>(
  h: Html.H<Msg>,
  page: ExamplePage,
  step: ExampleStep,
  index: number
) =>
  PhoneFrame(h, {
    bezel: true,
    key: `step-${page.id}-${index}`,
    src: frameSrc.step(step),
    title: `${index + 1}. ${step.title}`,
  });

const TryIt = <Msg>(h: Html.H<Msg>, page: ExamplePage) => {
  const [first] = page.steps;

  if (first === undefined) {
    return h.div
      .class("flex min-w-0 flex-col gap-3")
      .children(
        h.p.class("m-0 text-sm text-muted-foreground").children("No steps.")
      );
  }

  return DesktopFrame(h, {
    interactive: true,
    key: `try-it-${page.id}`,
    src: frameSrc.step(first),
    title: first.title,
  });
};

const CodeView = <Msg>(h: Html.H<Msg>, page: ExamplePage) =>
  h.pre
    .class(
      "m-0 max-h-96 min-w-0 overflow-auto whitespace-pre rounded-md bg-muted p-3 text-sm leading-relaxed"
    )
    .children(pageSource(page));

const ExampleComponent = Html.component({
  message: ExampleMessageSchema,
  model: ExampleModelSchema,
  name: "KitExamplePage",
  props: Schema.Struct({ pageId: Schema.String }),
}).make({
  init: () => ({ index: 0, view: views[0] ?? "steps" }),
  update: {
    StepPicked: ($, { index }) => $.evolve({ index }),
    ViewPicked: ($, { view }) => $.evolve({ view }),
  },
  view: (h, model) => {
    const page = Option.getOrUndefined(
      Arr.findFirst(kitPages, (candidate) => candidate.id === h.props.pageId)
    );

    if (page === undefined || page.level !== "examples") {
      return h.div
        .class("flex min-w-0 flex-col gap-3")
        .children(
          h.p.class("m-0 text-sm text-muted-foreground").children("No example.")
        );
    }

    const links = linksFor(page, kitPages, KitUsage);

    const stepsView = h.div
      .class("grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4")
      .children(
        Arr.map(page.steps, (step, index) =>
          h.figure
            .key(`${page.id}-${index}`)
            .class("m-0 flex min-w-0 flex-col gap-2")
            .children(
              StepHeading(h, index, step),
              h.div
                .class("min-w-0 flex-1")
                .children(StepFrame(h, page, step, index))
            )
        )
      );

    const nonSteps = model.view === "code" ? CodeView(h, page) : TryIt(h, page);

    const showing = model.view === "steps" ? stepsView : nonSteps;

    return h.div.class("flex min-w-0 flex-col gap-8").children(
      Header(h, {
        eyebrow: "Example",
        summary: page.summary,
        title: page.title,
        trailing: Segments(h, {
          fit: "content",
          items: views,
          label: "Example view",
          labelOf: (view) => viewLabels[view],
          name: `example-view-${page.id}`,
          onPicked: (view) => ExampleMessageSchema.ViewPicked({ view }),
          value: model.view,
        }),
      }),
      showing,
      h.div.class("grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2").children(
        Card(h, { size: "list" }).children(
          CardContent(h).children(
            h.h3
              .class("m-0 mb-2 text-base font-semibold")
              .children("Why it works"),
            h.ul
              .class("m-0 flex list-disc min-w-0 flex-col gap-1 pl-5 text-sm")
              .children(
                Arr.map(page.why, (reason) => h.li.key(reason).children(reason))
              )
          )
        ),
        Card(h, { size: "list" }).children(
          CardContent(h).children(
            h.h3.class("m-0 mb-2 text-base font-semibold").children("Made of"),
            h.div.class("flex min-w-0 flex-col gap-2").children(
              PageLinks(h, {
                label: "Blocks",
                on: "card",
                pages: links.blocks,
              }),
              PageLinks(h, {
                label: "Parts",
                on: "card",
                pages: links.parts,
              })
            )
          )
        )
      )
    );
  },
});

/** The whole example page: a module-level component, keyed by page id. */
export const ExamplePageView = <Msg>(h: Html.H<Msg>, page: ExamplePage) =>
  ExampleComponent(h, {
    key: `example-${page.id}`,
    props: { pageId: page.id },
  });
