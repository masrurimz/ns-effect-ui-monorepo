import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

/** A piece of a page. It holds no messages, so anything that changes is its own component inside. */
export type KitView = <Msg>(h: Html.H<Msg>) => View.Content<Msg>;

export interface Specimen {
  /** Also the name of the top-level `const` in the page file that holds the view, shown as its code. */
  readonly name: string;
  readonly note?: string | undefined;
  readonly title: string;
  readonly view: KitView;
}

export interface Usage {
  readonly good: boolean;
  readonly text: string;
  readonly view: KitView;
}

interface KitPageBase {
  readonly icon: IconNode;
  /** The last part of the address. Unique in the whole kit. */
  readonly id: string;
  readonly summary: string;
  readonly title: string;
}

interface SpecimenPage extends KitPageBase {
  /** One small static picture of the part or block, about 240px wide and at most 110px tall. Shown inert on the front page and list pages. */
  readonly cover: KitView;
  /** Draw `cover` in its own small phone frame, for parts that open over the whole page. */
  readonly coverFramed?: true | undefined;
  readonly keys?: readonly { readonly does: string; readonly key: string }[];
  readonly specimens: readonly [Specimen, ...Specimen[]];
  readonly usage?: readonly Usage[] | undefined;
}

export interface PartPage extends SpecimenPage {
  /** The kit files it shows, such as `button` for `shared/ui/button.ts`. */
  readonly files: readonly [string, ...string[]];
  readonly group: "Actions" | "Display" | "Inputs" | "Overlays";
  readonly level: "parts";
}

export interface BlockPage extends SpecimenPage {
  /** The names it shows from `@ns-effect-ui/shared/kit`. */
  readonly exports: readonly [string, ...string[]];
  readonly group:
    | "Charts"
    | "Feedback"
    | "Forms"
    | "Layout"
    | "Lists"
    | "Navigation";
  readonly level: "blocks";
}

/** Done in the real app after the page loads. Names match the visible label or accessible name. */
export type PlayStep =
  | { readonly click: string }
  | { readonly fill: string; readonly value: string };

export interface ExampleStep {
  readonly path: string;
  readonly play?: readonly PlayStep[] | undefined;
  readonly scene?:
    | "empty"
    | "error"
    | "forbidden"
    | "full"
    | "loading"
    | undefined;
  readonly signedIn?: boolean | undefined;
  readonly title: string;
}

export interface ExamplePage extends KitPageBase {
  /** Files of `shared-app/src` that draw its screens. They give "Made of". */
  readonly files: readonly [string, ...string[]];
  readonly group: "Empty and errors" | "Money" | "People" | "Tasks";
  readonly level: "examples";
  readonly steps: readonly [ExampleStep, ...ExampleStep[]];
  readonly why: readonly string[];
}

export interface StylePage extends KitPageBase {
  readonly level: "style";
  readonly view: KitView;
}

export type KitPage = BlockPage | ExamplePage | PartPage | StylePage;
