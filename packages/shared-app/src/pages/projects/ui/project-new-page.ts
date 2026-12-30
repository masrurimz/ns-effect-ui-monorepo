import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Schema from "effect/Schema";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import {
  blankProject,
  ProjectDraftSchema,
  ProjectForm,
} from "../../../features/project-form/index.ts";
import {
  CreateProjectCommand,
  WorkspaceViewQuery,
} from "../../../shared/api/index.ts";
import { Page } from "../../../shared/ui/blocks/index.ts";

export const ProjectNewPageMessageSchema = UiSchema.TaggedEnum({
  Cancelled: {},
  CreateFailed: {},
  Created: { id: Schema.String },
  Submitted: { draft: ProjectDraftSchema },
});

export const ProjectNewPageEventsSchema = UiSchema.TaggedEnum({
  Cancelled: {},
  Created: { id: Schema.String },
});

export const ProjectNewPageNoDeps = Html.component({
  events: ProjectNewPageEventsSchema,
  message: ProjectNewPageMessageSchema,
  model: Schema.Struct({ failure: Schema.String, saving: Schema.Boolean }),
  name: "ProjectNewPage",
  props: Schema.Struct({ tenantId: Schema.String }),
  queries: {
    workspace: {
      args: ({ props }) => ({ tenantId: props.tenantId }),
      dropPrevious: true,
      query: WorkspaceViewQuery,
    },
  },
  restore: (model) => ({ ...model, saving: false }),
}).make({
  init: () => ({ failure: "", saving: false }),
  update: {
    Cancelled: ($) => $.emit(ProjectNewPageEventsSchema.Cancelled()),
    CreateFailed: ($) =>
      $.evolve({
        failure: "Could not create the project. Try again.",
        saving: false,
      }),
    Created: ($, { id }) =>
      $.evolve({ saving: false }).emit(
        ProjectNewPageEventsSchema.Created({ id })
      ),
    Submitted: ($, { draft }) =>
      $.evolve({ failure: "", saving: true }).run(
        CreateProjectCommand.make(draft).pipe(
          Command.match({
            onFailure: () => ProjectNewPageMessageSchema.CreateFailed(),
            onSuccess: ({ id }) => ProjectNewPageMessageSchema.Created({ id }),
          }),
          Command.afterRefetch("5 seconds")
        )
      ),
  },
  view: (h, model) => {
    if (
      AsyncResult.isSuccess(h.queries.workspace) &&
      !h.queries.workspace.value.can.createProject
    ) {
      return Page(h, {
        subtitle: "Ask a chair to create projects in this workspace.",
        title: "You cannot create projects",
      });
    }

    return Page(h, {
      eyebrow: "Projects",
      subtitle: "Name it, pick a colour, and set the dates.",
      title: "New project",
    }).children(
      ProjectForm(h, {
        key: "new-project",
        onEmit: {
          Cancelled: () => ProjectNewPageMessageSchema.Cancelled(),
          Submitted: ({ draft }) =>
            ProjectNewPageMessageSchema.Submitted({ draft }),
        },
        props: {
          draft: blankProject,
          failure: model.failure,
          saving: model.saving,
          showBudget: true,
          submitLabel: "Create project",
        },
      })
    );
  },
});
