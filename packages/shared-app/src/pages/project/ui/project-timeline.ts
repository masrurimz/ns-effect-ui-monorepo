import type { Task } from "@ns-effect-ui/domain";
import type { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Num from "effect/Number";
import * as Order from "effect/Order";
import * as Rec from "effect/Record";

export interface TimelineBar {
  readonly done: number;
  readonly end: DateTime.Utc;
  readonly offset: number;
  readonly started: boolean;
  readonly start: DateTime.Utc;
  readonly tag: string;
  readonly total: number;
  readonly width: number;
}

export interface Timeline {
  readonly bars: readonly TimelineBar[];
  readonly undated: number;
}

const byTime = Order.mapInput(
  Order.Number,
  (value: DateTime.Utc) => value.epochMilliseconds
);

const minimumWidth = 3;

export const timelineOf = (tasks: readonly Task[]): Timeline => {
  const dated = Arr.flatMap(tasks, (task) => {
    if (task.dueAt === null || task.dueAt === undefined) {
      return [];
    }

    const start = Order.min(byTime)(
      task.startedAt ?? task.createdAt,
      task.dueAt
    );

    return [{ end: task.dueAt, start, task }];
  });

  if (!Arr.isArrayNonEmpty(dated)) {
    return { bars: [], undated: tasks.length };
  }

  const first = Arr.min(
    Arr.map(dated, (item) => item.start),
    byTime
  ).epochMilliseconds;

  const last = Arr.max(
    Arr.map(dated, (item) => item.end),
    byTime
  ).epochMilliseconds;

  const span = Math.max(last - first, 1);

  const bars = Arr.map(
    Rec.toEntries(Arr.groupBy(dated, (item) => item.task.tag)),
    ([tag, items]): TimelineBar => {
      const start = Arr.min(
        Arr.map(items, (item) => item.start),
        byTime
      );

      const end = Arr.max(
        Arr.map(items, (item) => item.end),
        byTime
      );

      const width = Num.clamp(
        ((end.epochMilliseconds - start.epochMilliseconds) / span) * 100,
        { maximum: 100, minimum: minimumWidth }
      );

      return {
        done: Arr.filter(items, (item) => item.task.done).length,
        end,
        offset: Math.min(
          ((start.epochMilliseconds - first) / span) * 100,
          100 - width
        ),
        start,
        started: Arr.some(
          items,
          (item) => item.task.done || item.task.startedAt !== null
        ),
        tag,
        total: items.length,
        width,
      };
    }
  );

  return {
    bars: Arr.sortWith(
      bars,
      (bar) => bar.start.epochMilliseconds,
      Order.Number
    ),
    undated: tasks.length - dated.length,
  };
};
