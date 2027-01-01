import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableSortButton,
} from "@ns-effect-ui/shared/ui/table";
import type { TableSize } from "@ns-effect-ui/shared/ui/table";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Table as TableIcon } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const tableSizes: readonly TableSize[] = ["default", "sm"];

const invoices = [
  {
    amount: "Rp 12.500.000",
    supplier: "Toko Bangunan Jaya",
    title: "Materials",
  },
  { amount: "Rp 4.500.000", supplier: "Pak Asep", title: "Labour" },
  { amount: "Rp 2.800.000", supplier: "Toko Bangunan Jaya", title: "Paint" },
];

const sizes: KitView = (h) =>
  h.div.class("flex flex-col gap-4").children(
    Arr.map(tableSizes, (size) =>
      TableContainer(h)
        .key(`table-size-${size}`)
        .children(
          Table(h, { size }).children(
            TableHeader(h).children(
              TableRow(h).children(
                TableHead(h).children("Title"),
                TableHead(h, { class: "text-right" }).children("Supplier"),
                TableHead(h, { class: "text-right" }).children("Amount")
              )
            ),
            TableBody(h).children(
              Arr.map(invoices, (invoice) =>
                TableRow(h)
                  .key(`table-${size}-${invoice.title}`)
                  .children(
                    TableCell(h).children(invoice.title),
                    TableCell(h).children(invoice.supplier),
                    TableCell(h, { class: "text-right tabular-nums" }).children(
                      invoice.amount
                    )
                  )
              )
            ),
            TableCaption(h).children("Invoices for Rumah Lestari")
          )
        )
    )
  );

const striped: KitView = (h) =>
  TableContainer(h).children(
    Table(h, { striped: true }).children(
      TableHeader(h).children(
        TableRow(h).children(
          TableHead(h).children("Title"),
          TableHead(h, { class: "text-right" }).children("Amount")
        )
      ),
      TableBody(h).children(
        Arr.map(invoices, (invoice) =>
          TableRow(h)
            .key(`table-striped-${invoice.title}`)
            .children(
              TableCell(h).children(invoice.title),
              TableCell(h, { class: "text-right tabular-nums" }).children(
                invoice.amount
              )
            )
        )
      ),
      TableCaption(h).children("Invoices for Rumah Lestari")
    )
  );

const withFooter: KitView = (h) =>
  TableContainer(h).children(
    Table(h).children(
      TableHeader(h).children(
        TableRow(h).children(
          TableHead(h).children("Title"),
          TableHead(h, { class: "text-right" }).children("Amount")
        )
      ),
      TableBody(h).children(
        Arr.map(invoices, (invoice) =>
          TableRow(h)
            .key(`table-footer-${invoice.title}`)
            .children(
              TableCell(h).children(invoice.title),
              TableCell(h, { class: "text-right tabular-nums" }).children(
                invoice.amount
              )
            )
        )
      ),
      TableFooter(h).children(
        TableRow(h).children(
          TableCell(h).children("Total"),
          TableCell(h, { class: "text-right tabular-nums" }).children(
            "Rp 19.800.000"
          )
        )
      ),
      TableCaption(h, { variant: "hidden" }).children(
        "Invoices for Rumah Lestari"
      )
    )
  );

const sortDirections = ["none", "ascending", "descending"] as const;

const sortStates: KitView = (h) =>
  TableContainer(h).children(
    Table(h).children(
      TableHeader(h).children(
        TableRow(h).children(
          Arr.map(sortDirections, (direction) =>
            TableHead(h)
              .key(`table-sort-${direction}`)
              .attr("aria-sort", direction === "none" ? "none" : direction)
              .children(TableSortButton(h, { direction }).children("Amount"))
          ),
          TableHead(h).children("Title")
        )
      ),
      TableBody(h).children(
        TableRow(h).children(
          TableCell(h).children("Rp 12.500.000"),
          TableCell(h).children("Materials")
        )
      )
    )
  );

const TableSortMessageSchema = UiSchema.TaggedEnum({
  Sorted: { direction: Schema.Literals(["none", "ascending", "descending"]) },
});

const TableSortModelSchema = Schema.Struct({
  direction: Schema.Literals(["none", "ascending", "descending"]),
});

const TableSortComponent = Html.component({
  message: TableSortMessageSchema,
  model: TableSortModelSchema,
  name: "TableSort",
  props: Schema.Struct({}),
}).make({
  init: () => ({ direction: "none" as const }),
  update: {
    Sorted: ($, { direction }) => $.evolve({ direction }),
  },
  view: (h, model) =>
    TableContainer(h).children(
      Table(h).children(
        TableHeader(h).children(
          TableRow(h).children(
            TableHead(h, {
              class: "text-right",
            })
              .attr(
                "aria-sort",
                model.direction === "none" ? "none" : model.direction
              )
              .children(
                TableSortButton(h, { direction: model.direction })
                  .on(
                    "click",
                    TableSortMessageSchema.Sorted({
                      direction: Match.value(model.direction).pipe(
                        Match.when("none", (): "ascending" => "ascending"),
                        Match.when(
                          "ascending",
                          (): "descending" => "descending"
                        ),
                        Match.orElse((): "none" => "none")
                      ),
                    })
                  )
                  .children("Amount")
              ),
            TableHead(h).children("Title")
          )
        ),
        TableBody(h).children(
          TableRow(h).children(
            TableCell(h, { class: "text-right tabular-nums" }).children(
              "Rp 12.500.000"
            ),
            TableCell(h).children("Materials")
          )
        )
      )
    ),
});

const interactiveSort: KitView = (h) =>
  TableSortComponent(h, { key: "table-sort", props: {} });

const selectedRow: KitView = (h) =>
  TableContainer(h).children(
    Table(h).children(
      TableHeader(h).children(
        TableRow(h).children(
          TableHead(h).children("Title"),
          TableHead(h, { class: "text-right" }).children("Amount")
        )
      ),
      TableBody(h).children(
        TableRow(h, { selected: true }).children(
          TableCell(h).children("Materials"),
          TableCell(h, { class: "text-right tabular-nums" }).children(
            "Rp 12.500.000"
          )
        ),
        TableRow(h).children(
          TableCell(h).children("Labour"),
          TableCell(h, { class: "text-right tabular-nums" }).children(
            "Rp 4.500.000"
          )
        )
      ),
      TableCaption(h).children("Selected rows are marked.")
    )
  );

const cover: KitView = (h) =>
  TableContainer(h)
    .key("table-cover")
    .children(
      Table(h).children(
        TableHeader(h).children(
          TableRow(h).children(
            TableHead(h).children("Title"),
            TableHead(h, { class: "text-right" }).children("Amount")
          )
        ),
        TableBody(h).children(
          TableRow(h).children(
            TableCell(h).children("Materials"),
            TableCell(h, { class: "text-right tabular-nums" }).children(
              "Rp 12.500.000"
            )
          ),
          TableRow(h).children(
            TableCell(h).children("Labour"),
            TableCell(h, { class: "text-right tabular-nums" }).children(
              "Rp 4.500.000"
            )
          )
        )
      )
    );

export const tablePage: PartPage = {
  cover,
  files: ["table"],
  group: "Display",
  icon: TableIcon,
  id: "table",
  level: "parts",
  specimens: [
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "striped", title: "Striped", view: striped },
    { name: "withFooter", title: "With a footer", view: withFooter },
    { name: "sortStates", title: "Sort states", view: sortStates },
    {
      name: "interactiveSort",
      note: "Press the Amount header to cycle the sort. A real page sorts its rows too.",
      title: "Sortable",
      view: interactiveSort,
    },
    { name: "selectedRow", title: "Selected row", view: selectedRow },
  ],
  summary: "Rows of related values, one header per column.",
  title: "Table",
  usage: [
    {
      good: true,
      text: "Right-align figures and use a caption.",
      view: (h) =>
        TableContainer(h).children(
          Table(h).children(
            TableHeader(h).children(
              TableRow(h).children(
                TableHead(h).children("Title"),
                TableHead(h, { class: "text-right" }).children("Amount")
              )
            ),
            TableBody(h).children(
              TableRow(h).children(
                TableCell(h).children("Materials"),
                TableCell(h, { class: "text-right tabular-nums" }).children(
                  "Rp 12.500.000"
                )
              )
            ),
            TableCaption(h).children("Invoices for Rumah Lestari")
          )
        ),
    },
    {
      good: false,
      text: "A table for a single row.",
      view: (h) =>
        TableContainer(h).children(
          Table(h).children(
            TableBody(h).children(
              TableRow(h).children(
                TableCell(h).children("Materials"),
                TableCell(h).children("Rp 12.500.000")
              )
            )
          )
        ),
    },
  ],
};
