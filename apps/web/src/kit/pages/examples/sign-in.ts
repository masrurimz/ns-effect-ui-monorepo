import { KeyRound } from "lucide";

import type { ExamplePage } from "../../kit-page.ts";

export const signInPage: ExamplePage = {
  files: [
    "pages/sign-in/ui/sign-in-page.ts",
    "pages/sign-in/ui/sign-in-password-form.ts",
  ],
  group: "People",
  icon: KeyRound,
  id: "sign-in",
  level: "examples",
  steps: [
    {
      path: "/sign-in",
      signedIn: false,
      title: "The sign-in page",
    },
    {
      path: "/sign-in",
      play: [{ click: "Use a password" }],
      signedIn: false,
      title: "Use a password",
    },
    {
      path: "/sign-in",
      play: [
        { click: "Use a password" },
        { fill: "Email", value: "dewi@example.com" },
        { fill: "Password", value: "password" },
      ],
      signedIn: false,
      title: "Enter email and password",
    },
    {
      path: "/sign-in",
      play: [
        { click: "Use a password" },
        { fill: "Email", value: "dewi@example.com" },
        { fill: "Password", value: "password" },
        { click: "Sign in" },
      ],
      signedIn: false,
      title: "Sign in",
    },
  ],
  summary: "Sign in with an email and a password, starting signed out.",
  title: "Sign in",
  why: [
    "The email step stays first, so a new person gets a code and a returning person picks a password.",
    "Use a password swaps to the password form without leaving the page.",
    "The sign-in button keeps the same label on both steps, so the last tap is always the same.",
  ],
};
