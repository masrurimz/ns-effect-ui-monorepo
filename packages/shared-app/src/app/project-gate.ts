import type { ProjectSummary } from "@ns-effect-ui/domain";
import * as Arr from "effect/Array";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import {
  LoadFailedCard,
  LoadingRows,
  NotFoundBody,
  Page,
} from "../shared/ui/blocks/index.ts";
import { AppMessageSchema } from "./app-schema.ts";
import type { AppMessage } from "./app-schema.ts";

export const projectGate = <R>(
  h: Html.H<AppMessage>,
  projects: AsyncResult.AsyncResult<readonly ProjectSummary[], unknown>,
  projectId: string,
  render: () => View.Content<AppMessage, R>
): View.Content<AppMessage, R> =>
  AsyncResult.match(projects, {
    onFailure: () =>
      h.div.children(
        Page(h, { title: "Project" }).children(
          LoadFailedCard(h, {
            onRetry: AppMessageSchema.RequestedReload(),
            title: "Could not load the project",
          })
        )
      ),
    onInitial: () =>
      h.div.children(
        Page(h, { title: "Project" }).children(
          LoadingRows(h, "Loading project")
        )
      ),
    onSuccess: ({ value }) =>
      Arr.some(value, (project) => project.id === projectId)
        ? render()
        : NotFoundBody(h, {
            onHome: AppMessageSchema.Navigated({
              page: "Home",
              travel: false,
            }),
          }),
  });
