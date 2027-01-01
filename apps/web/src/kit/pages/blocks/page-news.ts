import { Page, PageHeadline, countNews } from "@ns-effect-ui/shared/kit";
import type { CountWords, PageNews } from "@ns-effect-ui/shared/kit";
import { Button } from "@ns-effect-ui/shared/ui/button";
import * as Arr from "effect/Array";
import { Megaphone } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const invoiceWords: CountWords = {
  many: ["invoices", "wait for you"],
  none: "You're all caught up",
  one: ["invoice", "waits for you"],
};

const countWaiting: KitView = (h) =>
  Page(h, {
    action: Button(h, { size: "touch", variant: "brand-solid" }).children(
      "Add invoice"
    ),
    news: countNews(3, invoiceWords, "IDR 25.900.000 in total"),
    title: "Invoices",
  });

const countOne: KitView = (h) =>
  Page(h, { news: countNews(1, invoiceWords), title: "Invoices" });

const caughtUp: KitView = (h) =>
  Page(h, { news: countNews(0, invoiceWords), title: "Invoices" });

const amountLeft: KitView = (h) =>
  Page(h, {
    news: {
      detail: "Of IDR 50.000.000",
      strong: "IDR 43.800.000",
      text: "left to spend",
    },
    title: "Summary",
  });

const withProgress: KitView = (h) =>
  Page(h, {
    news: {
      detail: "Next: Send the building permit",
      ring: { done: 2, label: "Tasks done", total: 4 },
      strong: "50%",
      text: "done",
    },
    title: "Overview",
  });

const stillLoading: KitView = (h) => Page(h, { news: null, title: "Invoices" });

const formPage: KitView = (h) =>
  Page(h, { eyebrow: "Money", title: "Add invoice" });

const everyPageNews: readonly {
  readonly news: PageNews;
  readonly title: string;
}[] = [
  {
    news: {
      detail: "Friday, 1 January",
      strong: "2 tasks",
      text: "left for today",
    },
    title: "Home",
  },
  {
    news: { detail: "1 more due today", strong: "1 task", text: "is late" },
    title: "Today",
  },
  {
    news: {
      detail: "Next: Order the kitchen lamps",
      strong: "1 task",
      text: "coming up",
    },
    title: "Upcoming",
  },
  { news: { strong: "3 tasks", text: "still open" }, title: "All tasks" },
  { news: { strong: "1 task", text: "finished" }, title: "Done" },
  { news: { strong: "2 projects", text: "running" }, title: "Projects" },
  {
    news: {
      detail: "Next: Send the building permit",
      ring: { done: 2, label: "Tasks done", total: 4 },
      strong: "50%",
      text: "done",
    },
    title: "Overview",
  },
  { news: { strong: "3 tasks", text: "ready to start" }, title: "Board" },
  {
    news: {
      detail: "Ends 31 March",
      strong: "89 days",
      text: "to go",
    },
    title: "Timeline",
  },
  {
    news: {
      detail: "Of IDR 50.000.000",
      strong: "IDR 43.800.000",
      text: "left to spend",
    },
    title: "Summary",
  },
  {
    news: countNews(3, invoiceWords, "IDR 25.900.000 in total"),
    title: "Invoices",
  },
  {
    news: { strong: "IDR 6.200.000", text: "spent in December" },
    title: "Monthly",
  },
  {
    news: {
      detail: "IDR 6.200.000 so far",
      strong: "Listrik Mandiri",
      text: "was paid the most",
    },
    title: "Suppliers",
  },
  { news: { strong: "2 people", text: "on this project" }, title: "Team" },
  { news: { strong: "4 files", text: "shared here" }, title: "Files" },
  { news: { strong: "3 people", text: "work here" }, title: "People" },
  {
    news: { strong: "1 invite", text: "not accepted yet" },
    title: "Invites",
  },
  { news: { strong: "4 things", text: "need you" }, title: "Alerts" },
  {
    news: { strong: "2 devices", text: "signed in as you" },
    title: "Devices",
  },
  { news: { strong: "2 workspaces", text: "to work in" }, title: "Spaces" },
];

const everyPage: KitView = (h) =>
  h.div
    .class("flex min-w-0 flex-col gap-6 p-4")
    .children(
      Arr.map(everyPageNews, ({ news, title }) =>
        h.div
          .key(title)
          .class("flex min-w-0 flex-col gap-1")
          .children(
            h.p
              .attr("aria-hidden", "true")
              .class("m-0 text-eyebrow text-muted-foreground")
              .children(title),
            PageHeadline(h, { news, title })
          )
      )
    );

const pageNewsCover: KitView = (h) =>
  h.div
    .class("w-full min-w-0 px-4")
    .children(
      PageHeadline(h, { news: countNews(3, invoiceWords), title: "Invoices" })
    );

export const pageNewsPage: BlockPage = {
  cover: pageNewsCover,
  exports: ["PageHeadline"],
  group: "Layout",
  icon: Megaphone,
  id: "page-news",
  level: "blocks",
  specimens: [
    {
      name: "countWaiting",
      note: "How many need the person. The count takes the page's colour.",
      title: "Count",
      view: countWaiting,
    },
    {
      name: "countOne",
      note: "One has its own words.",
      title: "One",
      view: countOne,
    },
    {
      name: "caughtUp",
      note: "Nothing left is news too.",
      title: "Caught up",
      view: caughtUp,
    },
    {
      name: "amountLeft",
      note: "An amount, with what it is part of below.",
      title: "Amount",
      view: amountLeft,
    },
    {
      name: "withProgress",
      note: "A share of something finite gets the ring.",
      title: "Progress",
      view: withProgress,
    },
    {
      name: "stillLoading",
      note: "Pass null while loading or after an error. The page name shows.",
      title: "Loading",
      view: stillLoading,
    },
    {
      name: "formPage",
      note: "Forms and settings have no fact to tell, so they keep their name.",
      title: "No news",
      view: formPage,
    },
    {
      name: "everyPage",
      note: "One fact for every page that has one.",
      title: "Every page",
      view: everyPage,
    },
  ],
  summary: "The page header that says what is new, not where you are.",
  title: "Page news",
};
