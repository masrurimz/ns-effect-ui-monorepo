import { ConfirmDialog } from "@ns-effect-ui/shared/kit";
import { Badge } from "@ns-effect-ui/shared/ui/badge";
import { Button } from "@ns-effect-ui/shared/ui/button";
import type { ButtonVariant } from "@ns-effect-ui/shared/ui/button";
import { ButtonGroup } from "@ns-effect-ui/shared/ui/button-group";
import {
  CheckboxIndicator,
  CheckboxLabel,
  CheckboxRoot,
} from "@ns-effect-ui/shared/ui/checkbox";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@ns-effect-ui/shared/ui/empty";
import { Input } from "@ns-effect-ui/shared/ui/input";
import {
  ProgressIndicator,
  ProgressLabel,
  ProgressRoot,
  ProgressTrack,
  ProgressValue,
} from "@ns-effect-ui/shared/ui/progress";
import { Switch, SwitchLabel } from "@ns-effect-ui/shared/ui/switch";
import {
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsRoot,
  TabsTab,
} from "@ns-effect-ui/shared/ui/tabs";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { Checkbox, Progress, Tabs } from "effect/ui/kit";

const buttonVariants: readonly ButtonVariant[] = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "brand",
  "destructive",
  "link",
  "surface",
  "field",
  "muted",
];

const buttonSizes = [
  "sm",
  "default",
  "lg",
  "touch",
  "touch-lg",
  "pill",
] as const;

const badgeVariants = [
  "default",
  "secondary",
  "outline",
  "brand",
  "destructive",
  "success",
  "warning",
] as const;

const inputSizes = ["sm", "default", "lg", "touch"] as const;

const tabValues = ["overview", "projects", "account"] as const;

const tabLabels: Readonly<Record<(typeof tabValues)[number], string>> = {
  account: "Account",
  overview: "Overview",
  projects: "Projects",
};

export const KitBasicsMessageSchema = UiSchema.TaggedEnum({
  ClosedConfirm: {},
  ConfirmedDelete: {},
  Ignored: {},
  OpenedConfirm: {},
  PressedButton: { label: Schema.String },
  TabSelected: { value: Schema.String },
  ToggledCheckbox: { checked: Schema.Boolean },
  ToggledSwitch: { checked: Schema.Boolean },
  UpdatedInput: {
    size: Schema.Literals(["sm", "default", "lg", "touch"]),
    value: Schema.String,
  },
});

type KitBasicsMessage = typeof KitBasicsMessageSchema.Type;

const KitBasicsModelSchema = Schema.Struct({
  boxChecked: Schema.Boolean,
  confirmOpen: Schema.Boolean,
  inputs: Schema.Struct({
    default: Schema.String,
    lg: Schema.String,
    sm: Schema.String,
    touch: Schema.String,
  }),
  lastPressed: Schema.String,
  switchOn: Schema.Boolean,
  tab: Schema.String,
});

const Row = (
  h: Html.H<KitBasicsMessage>,
  title: string,
  content: View.Content<KitBasicsMessage>
) =>
  h.div
    .class(
      "flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4"
    )
    .children(
      h.p.class("m-0 text-sm font-semibold text-foreground").children(title),
      content
    );

export const KitBasicsSection = Html.component({
  message: KitBasicsMessageSchema,
  model: KitBasicsModelSchema,
  name: "KitBasics",
}).make({
  init: () => ({
    boxChecked: true,
    confirmOpen: false,
    inputs: { default: "Value", lg: "Value", sm: "Value", touch: "Value" },
    lastPressed: "",
    switchOn: true,
    tab: "overview",
  }),
  update: {
    ClosedConfirm: ($) => $.evolve({ confirmOpen: false }),
    ConfirmedDelete: ($) =>
      $.evolve({ confirmOpen: false, lastPressed: "Confirmed" }),
    Ignored: ($) => $.evolve({}),
    OpenedConfirm: ($) => $.evolve({ confirmOpen: true }),
    PressedButton: ($, { label }) => $.evolve({ lastPressed: label }),
    TabSelected: ($, { value }) => $.evolve({ tab: value }),
    ToggledCheckbox: ($, { checked }) => $.evolve({ boxChecked: checked }),
    ToggledSwitch: ($, { checked }) => $.evolve({ switchOn: checked }),
    UpdatedInput: ($, { size, value }) =>
      $.evolve({ inputs: { ...$.model.inputs, [size]: value } }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-4").children(
      Row(
        h,
        "Button variants",
        h.div.class("flex flex-wrap items-center gap-2").children(
          Arr.map(buttonVariants, (variant) =>
            Button(h, {
              onPress: KitBasicsMessageSchema.PressedButton({
                label: variant,
              }),
              variant,
            }).children(variant)
          ),
          model.lastPressed === ""
            ? null
            : h.span
                .class("text-sm text-muted-foreground")
                .children(`Pressed ${model.lastPressed}`)
        )
      ),
      Row(
        h,
        "Button sizes",
        h.div.class("flex flex-wrap items-center gap-2").children(
          Arr.map(buttonSizes, (size) =>
            Button(h, {
              onPress: KitBasicsMessageSchema.PressedButton({ label: size }),
              size,
            }).children(size)
          )
        )
      ),
      Row(
        h,
        "ButtonGroup",
        ButtonGroup(h, { label: "Alignment" }).children(
          Button(h, {
            onPress: KitBasicsMessageSchema.PressedButton({ label: "Left" }),
            variant: "outline",
          }).children("Left"),
          Button(h, {
            onPress: KitBasicsMessageSchema.PressedButton({ label: "Center" }),
            variant: "outline",
          }).children("Center"),
          Button(h, {
            onPress: KitBasicsMessageSchema.PressedButton({ label: "Right" }),
            variant: "outline",
          }).children("Right")
        )
      ),
      Row(
        h,
        "Badge",
        h.div.class("flex flex-wrap items-center gap-2").children(
          Arr.map(badgeVariants, (variant) =>
            Badge(h, { size: "default", variant }).children(variant)
          ),
          Badge(h, { size: "sm", variant: "brand" }).children("sm"),
          Badge(h, { size: "lg", variant: "brand" }).children("lg")
        )
      ),
      Row(
        h,
        "Input sizes",
        h.div.class("flex max-w-md flex-col gap-2").children(
          Arr.map(inputSizes, (size) =>
            Input(h, {
              onUpdate: ({ value }) =>
                KitBasicsMessageSchema.UpdatedInput({ size, value }),
              props: { value: model.inputs[size] },
              size,
            }).attr("aria-label", `Input ${size}`)
          )
        )
      ),
      Row(
        h,
        "Tabs",
        Tabs(h, {
          key: "tabs-1",
          onEmit: {
            Selected: ({ value }) =>
              KitBasicsMessageSchema.TabSelected({ value }),
          },
          props: {
            tabs: Arr.map(tabValues, (value) => ({ value })),
            value: model.tab,
          },
          view: (tabs) =>
            TabsRoot(h, tabs).children(
              TabsList(h, tabs, { variant: "segmented" }).children(
                Arr.map(tabValues, (value) =>
                  TabsTab(h, tabs, { value }).children(tabLabels[value])
                ),
                TabsIndicator(h, tabs)
              ),
              TabsPanel(h, tabs, { value: "overview" })?.children(
                "Workspace stats for the selected tab."
              ),
              TabsPanel(h, tabs, { value: "projects" })?.children(
                "Milestones for the selected tab."
              ),
              TabsPanel(h, tabs, { value: "account" })?.children(
                "Profile settings for the selected tab."
              )
            ),
        })
      ),
      Row(
        h,
        "Progress",
        h.div.class("flex max-w-md flex-col gap-4").children(
          Progress(h, {
            key: "progress-2",
            props: { value: 64 },
            view: (progress) =>
              ProgressRoot(h, progress, { size: "md" }).children(
                ProgressLabel(h, progress).children("Upload"),
                ProgressValue(h, progress),
                ProgressTrack(h, progress).children(
                  ProgressIndicator(h, progress)
                )
              ),
          }),
          Progress(h, {
            key: "progress-3",
            props: { value: null },
            view: (progress) =>
              ProgressRoot(h, progress, {
                size: "sm",
                variant: "success",
              }).children(
                ProgressLabel(h, progress).children("Working"),
                ProgressValue(h, progress),
                ProgressTrack(h, progress).children(
                  ProgressIndicator(h, progress)
                )
              ),
          })
        )
      ),
      Row(
        h,
        "Switch",
        h.div.class("flex flex-col gap-3").children(
          SwitchLabel(h).children(
            Switch(h, {
              onToggle: ({ checked }) =>
                KitBasicsMessageSchema.ToggledSwitch({ checked }),
              props: { checked: model.switchOn },
              size: "sm",
            }).attr("aria-label", "Small switch"),
            "Small"
          ),
          SwitchLabel(h).children(
            Switch(h, {
              onToggle: ({ checked }) =>
                KitBasicsMessageSchema.ToggledSwitch({ checked }),
              props: { checked: model.switchOn },
            }).attr("aria-label", "Default switch"),
            "Default"
          ),
          SwitchLabel(h).children(
            Switch(h, {
              onToggle: ({ checked }) =>
                KitBasicsMessageSchema.ToggledSwitch({ checked }),
              props: { checked: model.switchOn },
              size: "lg",
            }).attr("aria-label", "Large switch"),
            "Large"
          )
        )
      ),
      Row(
        h,
        "Checkbox",
        h.div.class("flex flex-col gap-3").children(
          CheckboxLabel(h).children(
            Checkbox(h, {
              key: "checkbox-7",
              onEmit: {
                Toggled: ({ checked }) =>
                  KitBasicsMessageSchema.ToggledCheckbox({ checked }),
              },
              props: { checked: model.boxChecked },
              view: (checkbox) =>
                CheckboxRoot(h, checkbox).children(
                  CheckboxIndicator(h, checkbox)
                ),
            }),
            "Checked state"
          ),
          CheckboxLabel(h).children(
            Checkbox(h, {
              key: "checkbox-8",
              onEmit: {
                Toggled: () => KitBasicsMessageSchema.Ignored(),
              },
              props: { checked: false, indeterminate: true },
              view: (checkbox) =>
                CheckboxRoot(h, checkbox).children(
                  CheckboxIndicator(h, checkbox)
                ),
            }),
            "Indeterminate"
          )
        )
      ),
      Row(
        h,
        "Empty",
        Empty(h, { variant: "outline" }).children(
          EmptyHeader(h).children(
            EmptyTitle(h).children("Nothing here yet"),
            EmptyDescription(h).children(
              "Create the first item to see it listed here."
            )
          ),
          EmptyContent(h).children(
            Button(h, {
              onPress: KitBasicsMessageSchema.PressedButton({
                label: "Create",
              }),
              size: "touch",
            }).children("Create item")
          )
        )
      ),
      Row(
        h,
        "ConfirmDialog",
        ConfirmDialog(h, {
          confirmLabel: "Delete draft",
          description: "This removes the draft for good.",
          id: "kit-basics-delete",
          onCancel: KitBasicsMessageSchema.ClosedConfirm(),
          onConfirm: KitBasicsMessageSchema.ConfirmedDelete(),
          onOpen: KitBasicsMessageSchema.OpenedConfirm(),
          open: model.confirmOpen,
          saving: false,
          title: "Delete this draft?",
          trigger: Button(h, { variant: "destructive" }).children(
            "Delete draft"
          ),
        })
      )
    ),
});
