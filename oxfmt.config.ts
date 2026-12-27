import ultracite from "ultracite/oxfmt";

export default {
  ...ultracite,
  ignorePatterns: [
    ...(ultracite.ignorePatterns ?? []),
    "packages/ui-nativescript/**",
    "packages/ui-nativescript-desktop/**",
    "apps/*/dist/**",
    "apps/mobile/platforms/**",
    "**/App_Resources/**",
    "tools/oxlint/anti-slop/**",
    ".agents/skills/**",
    "packages/shared-app/src/shared/ui/effectcn/**",
    "packages/shared-app/src/shared/lib/cn.ts",
    "packages/shared-app/src/styles/{tailwind,themes,tokens}.css",
  ],
};
