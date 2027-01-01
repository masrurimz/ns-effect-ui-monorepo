import {
  Device,
  Insets,
  keyboardLayerWeb,
  Viewport,
} from "@ns-effect-ui/shared";
import {
  GroupedSeparator,
  IconTile,
  ListCard,
  ListDecision,
  ListFact,
  ListRow,
  LucideIcon,
  PersonAvatar,
  RowText,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import { Card } from "@ns-effect-ui/shared/ui/card";
import {
  CheckboxIndicator,
  CheckboxRoot,
} from "@ns-effect-ui/shared/ui/checkbox";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Checkbox } from "effect/ui/kit";
import {
  Check,
  ChevronDown,
  Ellipsis,
  FileText,
  Image as ImageIcon,
  Layers,
} from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const ListRowExampleMessage = UiSchema.TaggedEnum({
  Ignored: {},
  Pressed: { label: Schema.String },
  ReviewToggled: { id: Schema.String },
  TaskToggled: { checked: Schema.Boolean },
});

type ListRowExampleMsg = typeof ListRowExampleMessage.Type;

const ListRowExampleModel = Schema.Struct({
  expandedId: Schema.NullOr(Schema.String),
  lampDone: Schema.Boolean,
  pressed: Schema.String,
});

const waitingInvoices = [
  {
    detail: "Issued today",
    eyebrow: "Materials",
    id: "toko-bangunan",
    title: "Toko Bangunan Jaya",
    value: "12.500.000",
  },
  {
    detail: "Issued today",
    eyebrow: "Labour",
    id: "pak-asep",
    title: "Pak Asep",
    value: "4.500.000",
  },
  {
    detail: "Issued 28 Dec",
    eyebrow: "Materials",
    id: "granito-jaya",
    title: "Granito Jaya",
    value: "8.900.000",
  },
] as const;

const ListRowExample = Html.component({
  message: ListRowExampleMessage,
  model: ListRowExampleModel,
  name: "ListRowExample",
  props: Schema.Struct({
    part: Schema.Literals(["menu", "needs-you", "tick"]),
  }),
  reads: { device: Device },
}).make({
  init: () => ({
    expandedId: "toko-bangunan",
    lampDone: false,
    pressed: "",
  }),
  update: {
    Ignored: ($) => $.evolve({}),
    Pressed: ($, { label }) => $.evolve({ pressed: label }),
    ReviewToggled: ($, { id }) =>
      $.evolve({
        expandedId: $.model.expandedId === id ? null : id,
      }),
    TaskToggled: ($, { checked }) => $.evolve({ lampDone: checked }),
  },
  view: (h, model) => {
    const pressed = (label: string) => ListRowExampleMessage.Pressed({ label });

    const phoneReject = () =>
      Button(h, {
        onPress: pressed("Reject"),
        size: "decision",
        variant: "track",
      }).children("Reject");

    const phoneApprove = () =>
      Button(h, {
        onPress: pressed("Approve"),
        size: "decision",
        variant: "brand-solid",
      }).children([LucideIcon(h, { icon: Check }), "Approve"]);

    const desktopActions = () =>
      h.div.class("flex shrink-0 items-center gap-2").children(
        Button(h, {
          onPress: pressed("Reject"),
          size: "decision-sm",
          variant: "muted",
        }).children("Reject"),
        Button(h, {
          onPress: pressed("Approve"),
          size: "decision-sm",
          variant: "brand",
        }).children("Approve")
      );

    const decisionPanel = (factValue: string) =>
      h.div.class("flex flex-col gap-3").children(
        ListFact(h, {
          label: "Left in budget after this",
          value: factValue,
        }),
        ListDecision(h, { approve: phoneApprove(), reject: phoneReject() })
      );

    const menuButton = (name: string) =>
      Button(h, {
        onPress: pressed(`Menu for ${name}`),
        size: "icon-sm",
        variant: "muted",
      })
        .attr("aria-label", `More actions for ${name}`)
        .children(LucideIcon(h, { icon: Ellipsis }));

    const taskCheckbox = (
      key: string,
      checked: boolean,
      onToggle: ListRowExampleMsg
    ) =>
      Checkbox(h, {
        key,
        onEmit: { Toggled: () => onToggle },
        props: { checked },
        view: (checkbox) =>
          CheckboxRoot(h, checkbox).children(CheckboxIndicator(h, checkbox)),
      });

    if (h.props.part === "needs-you") {
      const { device } = h.reads;
      const phone = device.viewportNative || device.viewportWidth < 600;

      if (phone) {
        return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
          ListCard(h, {
            count: waitingInvoices.length,
            rows: Arr.map(waitingInvoices, (invoice) =>
              ListRow(h, {
                detail: invoice.detail,
                eyebrow: invoice.eyebrow,
                expand: {
                  id: `review-${invoice.id}`,
                  label: "Review",
                  onToggle: ListRowExampleMessage.ReviewToggled({
                    id: invoice.id,
                  }),
                  open: model.expandedId === invoice.id,
                  panel: decisionPanel("IDR 227.500.000"),
                },
                title: invoice.title,
                value: invoice.value,
              }).key(invoice.id)
            ),
            title: "Waiting for you",
          })
        );
      }

      return h.div.class("flex w-full max-w-260 flex-col gap-3").children(
        ListCard(h, {
          count: waitingInvoices.length,
          rows: Arr.map(waitingInvoices, (invoice) =>
            ListRow(h, {
              detail: invoice.detail,
              eyebrow: invoice.eyebrow,
              layout: "columns",
              title: invoice.title,
              trailing: desktopActions(),
              value: invoice.value,
            }).key(invoice.id)
          ),
          title: "Waiting for you",
        })
      );
    }

    if (h.props.part === "menu") {
      return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
        ListCard(h, {
          rows: [
            ListRow(h, {
              detail: "Invited 2 days ago",
              eyebrow: "Member",
              leading: PersonAvatar(h, { id: "sari", name: "Sari Agung" }),
              title: "sari@example.com",
              trailing: Button(h, {
                onPress: pressed("Resend to sari@example.com"),
                size: "decision-sm",
                variant: "brand",
              }).children("Resend"),
            }),
            ListRow(h, {
              detail: "Expired yesterday",
              eyebrow: "Officer",
              leading: PersonAvatar(h, { id: "budi", name: "Budi Utomo" }),
              title: "budi@example.com",
              trailing: Button(h, {
                onPress: pressed("Resend to budi@example.com"),
                size: "decision-sm",
                variant: "brand",
              }).children("Resend"),
            }),
          ],
        }),
        ListCard(h, {
          rows: [
            ListRow(h, {
              detail: "2,4 MB, by Dewi",
              eyebrow: "Contract",
              leading: IconTile(h, { icon: FileText }),
              title: "Kontrak renovasi.pdf",
              trailing: menuButton("Kontrak renovasi.pdf"),
            }),
            ListRow(h, {
              detail: "1,1 MB, by Pak Asep",
              eyebrow: "Photo",
              leading: IconTile(h, { icon: ImageIcon }),
              title: "Atap depan.jpg",
              trailing: menuButton("Atap depan.jpg"),
            }),
          ],
        })
      );
    }

    return h.div.class("flex w-full max-w-120 flex-col gap-3").children(
      ListCard(h, {
        rows: [
          ListRow(h, {
            detail: "Tomorrow, 09.00",
            eyebrow: "Rumah Lestari",
            leading: taskCheckbox(
              "task-lamps",
              model.lampDone,
              ListRowExampleMessage.TaskToggled({
                checked: !model.lampDone,
              })
            ),
            status: { text: "High", tone: "destructive" },
            title: "Order the lamps",
          }),
          ListRow(h, {
            detail: "Friday",
            eyebrow: "General",
            leading: taskCheckbox(
              "task-electrician",
              false,
              ListRowExampleMessage.Ignored()
            ),
            title: "Call the electrician",
          }),
        ],
      })
    );
  },
});

const ListRowExampleProvided = Component.provide(ListRowExample, [
  Device,
  Viewport.layerWeb,
  Insets.layerWeb,
  keyboardLayerWeb,
]);

const needsYou: KitView = (h) =>
  ListRowExampleProvided(h, { key: "needs-you", props: { part: "needs-you" } });

const decided: KitView = (h) =>
  h.div.class("flex w-full max-w-260 flex-col gap-5").children(
    ListCard(h, {
      rows: [
        ListRow(h, {
          detail: "By Dewi, 24 Dec",
          eyebrow: "Labour",
          layout: "columns",
          status: { text: "Approved", tone: "muted" },
          title: "Listrik Mandiri",
          value: "8.900.000",
        }),
        ListRow(h, {
          detail: "By Dewi, 22 Dec",
          eyebrow: "Materials",
          layout: "columns",
          status: { text: "Rejected", tone: "destructive" },
          title: "Toko Kita",
          value: "2.150.000",
        }),
      ],
      title: "Decided",
    }),
    Card(h, { size: "list" }).children(
      ...Arr.flatMap(
        [
          {
            detail: "Tomorrow, 09.00",
            eyebrow: "Rumah Lestari",
            title: "Order the lamps",
          },
          {
            detail: "Friday",
            eyebrow: "General",
            title: "Call the electrician",
          },
        ],
        (row, index) => [
          index === 0 ? null : GroupedSeparator(h),
          h.div
            .key(row.title)
            .class("px-3.5 py-3")
            .children(
              RowText(h, {
                detail: row.detail,
                eyebrow: row.eyebrow,
                title: row.title,
              })
            ),
        ]
      )
    )
  );

const menu: KitView = (h) =>
  ListRowExampleProvided(h, { key: "menu", props: { part: "menu" } });

const tick: KitView = (h) =>
  ListRowExampleProvided(h, { key: "tick", props: { part: "tick" } });

const longName: KitView = (h) =>
  ListCard(h, {
    rows: [
      ListRow(h, {
        detail: "Issued 28 Dec",
        eyebrow: "Materials",
        title: "Toko Bangunan Sumber Rejeki Makmur Sejahtera",
        trailing: LucideIcon(h, {
          class: "size-4 shrink-0 text-muted-foreground",
          icon: ChevronDown,
        }),
        value: "1.250.000.000",
      }),
      ListRow(h, {
        title: "Pak Asep",
        trailing: LucideIcon(h, {
          class: "size-4 shrink-0 text-muted-foreground",
          icon: ChevronDown,
        }),
        value: "4.500.000",
      }),
    ],
  });

const plainRows: KitView = (h) =>
  ListCard(h, {
    rows: [
      ListRow(h, {
        detail: "H. Mahfudz Elang",
        eyebrow: "Kota Surabaya",
        status: { text: "0 dari 42 dapat tempat", tone: "warning" },
        title: "Majelis Taklim Al-Hidayah",
        value: "42 orang",
      }),
      ListRow(h, {
        detail: "Rofi'ul Azmi",
        eyebrow: "Kota Surabaya",
        status: { text: "6 dari 38 dapat tempat", tone: "warning" },
        title: "Rombongan IPNU Rungkut",
        value: "38 orang",
      }),
    ],
  });

const rowTextRows = [
  ["Issued today", undefined, undefined, "Materials", "Toko Bangunan Jaya"],
  ["Done today", undefined, true, "Rumah Lestari", "Order the lamps"],
  ["Over the budget", "destructive", undefined, "Materials", "Granito Jaya"],
  [null, undefined, undefined, undefined, "Pak Asep"],
] as const;

const rowText: KitView = (h) =>
  ListCard(h, {
    rows: Arr.map(rowTextRows, ([detail, detailTone, done, eyebrow, title]) =>
      h.div
        .key(title)
        .class("px-4 py-3")
        .children(RowText(h, { detail, detailTone, done, eyebrow, title }))
    ),
  });

const listRowCover: KitView = (h) =>
  ListCard(h, {
    rows: [
      ListRow(h, {
        detail: "Issued today",
        eyebrow: "Materials",
        title: "Toko Bangunan Jaya",
        value: "12.500.000",
      }),
    ],
  });

export const listRowPage: BlockPage = {
  cover: listRowCover,
  exports: [
    "ListCard",
    "ListRow",
    "ListDecision",
    "ListFact",
    "RowText",
    "GroupedSeparator",
  ],
  group: "Lists",
  icon: Layers,
  id: "list-row",
  level: "blocks",
  specimens: [
    {
      name: "needsYou",
      note: "The first row is open. Review opens the decision in the row. Desktop shares one line.",
      title: "Needs you",
      view: needsYou,
    },
    {
      name: "decided",
      note: "The words carry the result. A grouped card separates its rows.",
      title: "Decided",
      view: decided,
    },
    {
      name: "menu",
      note: "One action sits at the end, as text. Rare actions hide behind one menu.",
      title: "Menu",
      view: menu,
    },
    {
      name: "tick",
      note: "Tasks keep the checkbox in front.",
      title: "Tick",
      view: tick,
    },
    {
      name: "longName",
      note: "Names wrap to two lines, missing parts leave no gap.",
      title: "Long name",
      view: longName,
    },
    {
      name: "plainRows",
      note: "The whole row opens the record. Amount right, status under it.",
      title: "No action",
      view: plainRows,
    },
    {
      name: "rowText",
      note: "A done title strikes through. A detail can carry the destructive tone.",
      title: "Row text",
      view: rowText,
    },
  ],
  summary: "One record per row. The right side says what you can do.",
  title: "List row",
};
