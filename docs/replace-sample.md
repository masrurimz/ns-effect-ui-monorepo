# Replacing the Tasks sample with your own entity

This template ships one sample entity, Tasks. A new app has no production data, so do not migrate the sample table to your entity with a rename. Create a new table for your entity and drop the old sample table in the same migration. Rename the code layer by layer, in the order below, and run the check named at the end of each layer.

The package scope in this guide is `@ns-effect-ui`. The init script rewrites it to your scope when you scaffold a new app, and it rewrites this guide with the rest of the tree.

## 0. Scaffold

Run the init command from the README first, then commit the result. The init script deletes itself, so this guide never names it by path.

Check: `bun run check`

## 1. Domain

- `packages/domain/src/tasks/task.ts`: rename the entity schema and its fields to your entity.
- `packages/domain/src/tasks/task-not-found.ts`: rename the tagged not-found error.
- `packages/domain/src/access.ts`: rename the actions, the resource name and the fact fields in the role table.
- `packages/domain/src/index.ts`: update the exports.

Move the two files into a folder named for your entity. Example: `packages/domain/src/tasks/task.ts` becomes a file with your entity name in the same layer.

Check: `bun run --filter @ns-effect-ui/domain check`

## 2. Contracts

- `packages/contracts/src/current-user/current-user.ts`: the create payload, with your fields.
- `packages/contracts/src/tasks/tasks-api.ts`: the REST group for your entity.
- `packages/contracts/src/tasks/tasks-rpc.ts`: the RPC names for your entity.
- `packages/contracts/src/api.ts`: the group rename.
- `packages/contracts/src/index.ts`: the export rename.

Check: `bun run --filter @ns-effect-ui/contracts check`

## 3. Database

- `packages/db/src/tasks/schema.ts`: the new table. Keep the tenant columns (`tenantId`, `orgId`, `ownerId`, `ledgerPath` on the sample), rename the primary key, unique, foreign key and index names to your table, and delete the sample columns your entity does not have.
- `packages/db/src/tasks/tasks.ts`: the repository, scoped by tenant, with the locked variants the access layer calls.
- `packages/db/src/access/scope-where.ts`: the fact field name in the column map.
- `packages/db/src/access/access-repo.ts`: the fact field name in the fact row schema and the facts object.
- `packages/db/src/schema.ts`: the export rename.
- `packages/db/src/index.ts`: the export rename.

Generate the migration. It needs no database and no environment variable. The hint tells Drizzle that your table is new and not a rename of `tasks`. Replace `<table>` with your table name.

```sh
bun run db:generate --hints '[{"type":"create","kind":"table","entity":["public","<table>"]}]'
```

Then append these statements to the end of the new `migration.sql` in `packages/db/migrations`. Without the grant, the app cannot read the table. Without the rest, one tenant can read the rows of another. Keep each `--> statement-breakpoint` marker, because the migration fails when two statements share a step.

```sql
--> statement-breakpoint
GRANT ALL ON TABLE <table> TO ns_app;--> statement-breakpoint
ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE <table> FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY <table>_tenant_isolation ON <table> USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), ''));
```

The generated migration drops the sample table. That is intended: a new app has no sample data to keep. Do not write a rename migration.

Check: `bun run test:db`

## 4. API

- `apps/api/src/tasks/handlers.ts`: list, create, update and delete through the access checks for your entity.
- `apps/api/src/server.ts`: handler keys must match the endpoint names in the contract.
- `apps/api/src/mcp.ts`: tool names, descriptions and failure unions for your entity.

Check: `bun run test apps/api/test`

## 5. Shared app

- `packages/shared-app/src/app/routes.ts`: the routes for your entity. Delete the charts route.
- `packages/shared-app/src/app/navigation/spaces.ts`: the one menu tree every bar, sidebar, sheet and search list reads. Delete the charts entry with its route.
- `scripts/palette.ts`: the brand colour is `appHue`. It writes `packages/shared-app/src/styles/palettes.css`.
- `packages/shared-app/src/app/app.ts`: the model draft fields and messages for your entity. Delete the sample-only messages and handlers.
- `packages/shared-app/src/pages/tasks/ui/tasks-page.ts`: the list page for your entity, with its composer and row actions.
- `packages/shared-app/src/pages/tasks/ui/task-home.ts`: the home view with the rows, the quick add field and the progress card. Delete the progress card.
- `packages/shared-app/src/pages/tasks/ui/tasks-page-message.ts`: the page messages.
- `packages/shared-app/src/pages/tasks/ui/task-groups.ts`: the due date groups. Delete this file and its test when your entity has no due date.
- `packages/shared-app/src/pages/tasks/ui/undo-window.ts`: the wait before a delete is final. Keep it for any entity.
- `packages/shared-app/src/pages/tasks/ui/create-task.ts`: the create command.
- `packages/shared-app/src/pages/tasks/ui/toggle-task.ts`: the update command for your entity. Rename it with the action.
- `packages/shared-app/src/pages/tasks/ui/delete-task.ts`: the delete command.
- `packages/shared-app/src/pages/tasks/ui/refresh-tasks.ts`: the refresh command.
- `packages/shared-app/src/pages/tasks/index.ts`: the page exports.
- `packages/shared-app/src/shared/api/tasks-query.ts`: the query with the new RPC names.
- `packages/shared-app/src/index.ts`: the export renames.
- `packages/shared-app/src/pages/charts/ui/charts-page.ts`: delete this file with its route. The chart UI kit in the shared layer can stay as unused shared code, or be deleted with its tests.

Check: `bun run test packages/shared-app/src/app/app.test.ts`

## 6. Tests

Update the tests that name the sample in `packages/db/test/tasks/tasks.test.ts`, `packages/db/test/access/scope-where.test.ts`, `packages/db/test/access/scope-equivalence.oracle.test.ts`, `packages/domain/test/access.test.ts`, `packages/contracts/test/access.test.ts` and `packages/shared-app/src/app/app.test.ts`. If a renamed or edited test is bound in `.ael/access/`, update the binding and run `mise exec -- ael pin`.

Diff-review every deleted line. Deleting a line that names a removed field can delete a whole single-line object that carries other fields, and the typecheck stays green while the test fails at runtime with a missing key.

Check: `bun run test`

## 7. Verify

- `packages/verify/src/coverage.ts`: rename the journey ids and remove globs for deleted pages.
- `packages/verify/journeys/create-task.json`: rewrite the steps for your labels, or replace the file with your create journey.
- `packages/verify/journeys/toggle-delete-task.json`: rewrite the steps for your labels, or replace the file with your update and delete journey.
- `packages/verify/journeys/tenant-isolation.json`: point it at your create journey.
- `packages/verify/journeys/pickers.json`: rewrite it for your pickers, or delete it with the sample pickers.
- `packages/verify/journeys/routing.json`: rewrite the route expectations.
- `packages/verify/src/websweep.ts`: remove the waits for deleted sample surfaces. A missing surface now fails with a named check instead of a bare timeout.

Two journey rules matter during the rewrite. An `expect` step with `text` matches the whole element text, so a sentence with more words after it does not match. Journeys that share one stack see rows created by earlier journeys, so never assume that a name your journey creates does not exist yet.

Check: `bun run proof`

## 8. Docs sweep

Rename the sample references in `README.md`, `AGENTS.md`, `scripts/doc-check.ts` and the design notes under `docs/design-access.md` and `docs/design-fullstack.md`. Delete this guide, its link in `README.md` and `scripts/replace-sample.test.ts`, which fails once the sample files are gone. Finish with a grep for the sample entity name. Only historical migrations should still match.

Check: `bun run check`
