import { ProgressCard } from "@ns-effect-ui/shared/kit";
import { ChartColumn } from "lucide";

import type { BlockPage, KitView } from "../../kit-page.ts";

const halfDone: KitView = (h) =>
  ProgressCard(h, {
    detail: "Next: call the electrician on Friday.",
    done: 5,
    label: "Tasks done",
    title: "50% done",
    total: 10,
  });

const notStarted: KitView = (h) =>
  ProgressCard(h, {
    detail: "Nothing done yet. Start with the roof.",
    done: 0,
    label: "Tasks done",
    title: "0% done",
    total: 8,
  });

const allDone: KitView = (h) =>
  ProgressCard(h, {
    detail: "All tasks are done. The roof is ready.",
    done: 8,
    label: "Tasks done",
    title: "100% done",
    total: 8,
  });

const noTasks: KitView = (h) =>
  ProgressCard(h, {
    detail: "Add the first task for Rumah Lestari.",
    done: 0,
    label: "Tasks done",
    title: "No tasks yet",
    total: 0,
  });

const progressCardCover: KitView = (h) =>
  ProgressCard(h, {
    detail: "Next: call the electrician on Friday.",
    done: 5,
    label: "Tasks done",
    title: "50% done",
    total: 10,
  });

export const progressCardPage: BlockPage = {
  cover: progressCardCover,
  exports: ["ProgressCard"],
  group: "Charts",
  icon: ChartColumn,
  id: "progress-card",
  level: "blocks",
  specimens: [
    {
      name: "halfDone",
      note: "The ring fills with the done share.",
      title: "Half done",
      view: halfDone,
    },
    {
      name: "notStarted",
      note: "At zero the ring stays empty.",
      title: "Not started",
      view: notStarted,
    },
    {
      name: "allDone",
      note: "A full ring at the total.",
      title: "All done",
      view: allDone,
    },
    {
      name: "noTasks",
      note: "With no total the ring stays empty.",
      title: "No tasks",
      view: noTasks,
    },
  ],
  summary: "How much of the work is done, in one ring.",
  title: "Progress card",
};
