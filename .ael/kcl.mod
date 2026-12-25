[package]
name = "ns_effect_ui"
edition = "v0.13.3"
version = "0.1.0"

[dependencies]
ael = { path = ".gen/ael" }
packs = { path = ".gen/packs" }

[ael]
ignore = [
    "apps/{linux,macos,mobile,web,windows}/**",
    "packages/{llm,verify}/**",
    "packages/ui-nativescript/**",
    "packages/ui-nativescript-desktop/**",
    "packages/db/drizzle.config.ts",
    "scripts/**",
    "tools/**",
    "*.config.ts",
]
