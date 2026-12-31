import type { AppRoute } from "../../shared/routes/index.ts";
import { APP_TITLE } from "../../shared/ui/blocks/index.ts";
import { labelForPage, parentLabelForPage } from "./shell-view.ts";
import { emptyBadges, pageOf, spacesFor } from "./spaces.ts";

type RouteTag = (typeof AppRoute.Type)["_tag"];

const bareRouteTags = new Set([
  "ForgotPassword",
  "Invite",
  "NotFound",
  "ResetPassword",
  "SignIn",
  "SignUp",
  "VerifyEmail",
]);

export const formTitles: Partial<Record<RouteTag, string>> = {
  EditProject: "Edit project",
  NewInvoice: "Add invoice",
  NewProject: "New project",
  NewTask: "New task",
  TaskDetail: "Task",
};

export const titleForTag = (tag: RouteTag): string => {
  if (bareRouteTags.has(tag)) {
    return APP_TITLE;
  }

  const formTitle = formTitles[tag];

  if (formTitle !== undefined) {
    return `${formTitle} · ${APP_TITLE}`;
  }

  const page = pageOf(tag);

  if (page === null) {
    return APP_TITLE;
  }

  const leafLabel = labelForPage(spacesFor([], emptyBadges), page);

  if (leafLabel === null) {
    return APP_TITLE;
  }

  const parentLabel =
    page === "Home"
      ? null
      : parentLabelForPage(spacesFor([], emptyBadges), page);

  return parentLabel === null || parentLabel === leafLabel
    ? `${leafLabel} · ${APP_TITLE}`
    : `${leafLabel} · ${parentLabel} · ${APP_TITLE}`;
};
