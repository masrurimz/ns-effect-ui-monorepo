import type { KitPage } from "./kit-page.ts";

const sources = import.meta.glob<string>("./pages/*/*.ts", {
  eager: true,
  import: "default",
  query: "?raw",
});

/** The text of the file a page is written in: `pages/<level>/<id>.ts`. */
export const pageSource = (page: Pick<KitPage, "id" | "level">): string =>
  sources[`./pages/${page.level}/${page.id}.ts`] ?? "";
