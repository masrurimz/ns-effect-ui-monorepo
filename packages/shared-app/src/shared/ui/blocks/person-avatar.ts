import type { Html } from "effect/ui/html";
import { Avatar } from "effect/ui/kit";

import { AvatarFallback, AvatarRoot } from "#ui/avatar";
import type { AvatarSize } from "#ui/avatar";

import { initialsFor } from "./shell/shell-types.ts";

export const PersonAvatar = <Msg>(
  h: Html.H<Msg>,
  options: {
    readonly id: string;
    readonly name: string;
    readonly size?: AvatarSize | undefined;
  }
) =>
  Avatar(h, {
    key: `person-${options.id}`,
    props: {},
    view: (avatar) =>
      AvatarRoot(h, avatar, {
        size: options.size ?? "sm",
        variant: "brand",
      })
        .attr("aria-hidden", "true")
        .children(
          AvatarFallback(h, avatar)?.children(initialsFor(options.name)) ?? null
        ),
  });
