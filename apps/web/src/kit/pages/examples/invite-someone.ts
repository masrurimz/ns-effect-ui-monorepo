import { UserRoundPlus } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const inviteSomeonePage: ExamplePage = {
  files: [
    "pages/members/ui/invite-member.ts",
    "pages/members/ui/members-cards.ts",
  ],
  group: "People",
  icon: UserRoundPlus,
  id: "invite-someone",
  level: "examples",
  steps: [
    {
      path: "/members/invites",
      title: "Open the invites page",
    },
    {
      path: "/members/invites",
      play: [{ fill: "Email", value: "invitee@example.com" }],
      title: "Enter the email",
    },
    {
      path: "/members/invites",
      play: [
        { fill: "Email", value: "invitee@example.com" },
        { click: "Send invite" },
      ],
      title: "Send the invite",
    },
  ],
  summary: "Invite someone by email and see the invite appear as waiting.",
  title: "Invite someone",
  why: [
    "The email field is first, so the invite starts with the person, not the paperwork.",
    "The place and role are already set from the workspace, so sending takes one tap.",
    "The sent invite shows up under waiting, ready to resend or revoke.",
  ],
};
