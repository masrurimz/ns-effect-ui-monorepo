import {
  IconTile,
  ListCard,
  ListDecision,
  ListFact,
  ListRow,
  LucideIcon,
  PersonAvatar,
} from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import {
  CheckboxIndicator,
  CheckboxRoot,
} from "@ns-effect-ui/shared/ui/checkbox";
import * as Arr from "effect/Array";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";
import { Checkbox } from "effect/ui/kit";
import {
  Check,
  ChevronDown,
  Ellipsis,
  FileText,
  Image as ImageIcon,
} from "lucide";

export const ListRowsSectionMessage = UiSchema.TaggedEnum({
  Ignored: {},
  Pressed: { label: Schema.String },
  ReviewToggled: { id: Schema.String },
  TaskToggled: { checked: Schema.Boolean },
});

type ListRowsMessage = typeof ListRowsSectionMessage.Type;

const ListRowsModel = Schema.Struct({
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

const Section = (
  h: Html.H<ListRowsMessage>,
  title: string,
  blurb: string,
  content: View.Content<ListRowsMessage>,
  widthClass = "max-w-120"
) =>
  h.section
    .class("flex flex-col gap-3")
    .children(
      h.h3.class("m-0 text-base font-semibold").children(title),
      h.p.class("m-0 text-sm text-muted-foreground").children(blurb),
      h.div.class(`flex w-full ${widthClass} flex-col gap-3`).children(content)
    );

export const ListRowsSection = Html.component({
  message: ListRowsSectionMessage,
  model: ListRowsModel,
  name: "ListRowsSection",
  props: Schema.Struct({}),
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
    const pressed = (label: string) =>
      ListRowsSectionMessage.Pressed({ label });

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
      h.div
        .class("flex flex-col gap-3")
        .children(
          ListFact(h, { label: "Left in budget after this", value: factValue }),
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
      onToggle: ListRowsMessage
    ) =>
      Checkbox(h, {
        key,
        onEmit: { Toggled: () => onToggle },
        props: { checked },
        view: (checkbox) =>
          CheckboxRoot(h, checkbox).children(CheckboxIndicator(h, checkbox)),
      });

    return h.div.class("flex flex-col gap-6").children(
      h.p
        .class("m-0 text-sm text-muted-foreground")
        .children(
          model.pressed === ""
            ? "One row card for invoices, invites, members, files and tasks. Press a button to see it report here."
            : `Pressed: ${model.pressed}`
        ),
      Section(
        h,
        "No action",
        "The whole row opens the record. Amount right, status under it.",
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
        })
      ),
      Section(
        h,
        "One action",
        "It sits at the end, as text. An avatar leads.",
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
        })
      ),
      Section(
        h,
        "Rare actions",
        "Behind one menu, never on show. An icon tile leads.",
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
      ),
      Section(
        h,
        "Quick tick",
        "Tasks keep the checkbox in front.",
        ListCard(h, {
          rows: [
            ListRow(h, {
              detail: "Tomorrow, 09.00",
              eyebrow: "Rumah Lestari",
              leading: taskCheckbox(
                "task-lamps",
                model.lampDone,
                ListRowsSectionMessage.TaskToggled({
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
                ListRowsSectionMessage.Ignored()
              ),
              title: "Call the electrician",
            }),
          ],
        })
      ),
      Section(
        h,
        "A decision",
        "Two equal buttons under the facts.",
        ListCard(h, {
          rows: [
            ListRow(h, {
              detail: "Issued today",
              eyebrow: "Materials",
              expand: {
                id: "decision-row",
                label: "Review",
                onToggle: ListRowsSectionMessage.Ignored(),
                open: true,
                panel: decisionPanel("IDR 227.500.000"),
              },
              title: "Toko Bangunan Jaya",
              value: "12.500.000",
            }),
          ],
        })
      ),
      Section(
        h,
        "Long and empty",
        "Names wrap to two lines, missing parts leave no gap.",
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
        })
      ),
      Section(
        h,
        "Expandable invoices",
        "The first row is open. Review opens the decision in the row; turning another row on closes this one.",
        ListCard(h, {
          count: waitingInvoices.length,
          rows: Arr.map(waitingInvoices, (invoice) =>
            ListRow(h, {
              detail: invoice.detail,
              eyebrow: invoice.eyebrow,
              expand: {
                id: `review-${invoice.id}`,
                label: "Review",
                onToggle: ListRowsSectionMessage.ReviewToggled({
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
      ),
      Section(
        h,
        "Columns",
        "Desktop: title, detail, amount and the buttons share one line each, so nothing opens or jumps.",
        h.div.class("flex flex-col gap-5").children(
          ListCard(h, {
            count: 3,
            rows: Arr.map(waitingInvoices, (invoice) =>
              ListRow(h, {
                detail: invoice.detail,
                eyebrow: invoice.eyebrow,
                layout: "columns",
                title: invoice.title,
                trailing: desktopActions(),
                value: invoice.value,
              }).key(`columns-${invoice.id}`)
            ),
            title: "Waiting for you",
          }),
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
          })
        ),
        "max-w-260"
      )
    );
  },
});
