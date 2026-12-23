# Deploy

This guide puts the app on one server with Docker. It suits a host you control behind a reverse proxy. CI runs the commands below on every change through `scripts/image-check.ts`.

The `Dockerfile` builds one image with two binaries. `/app/ns-server` serves the API and the web app on port 3000. `/app/ns-migrate` applies database migrations and exits.

## Before you start

- Install Docker with Compose on the server.
- Point a domain at the server. Run a reverse proxy, such as Caddy, that serves HTTPS and forwards to `127.0.0.1:3000`.
- Make the proxy replace any `X-Forwarded-For` header that a client sends. Sign-in limits count attempts per address in that header.

Set these values in the environment of the shell or in your deploy tool. Do not reuse the values from `.env.example`.

| Variable | Value |
| --- | --- |
| `BETTER_AUTH_URL` | The public address, such as `https://app.example.com`. Sign-in fails with `Invalid origin` when it differs from the address in the browser. |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32`. A new value signs everyone out. |
| `POSTGRES_PASSWORD` | Password of the database owner. Letters and digits only, because it goes into a URL. |
| `APP_DATABASE_PASSWORD` | Password of the `ns_app` role that the API uses. Letters and digits only. |
| `APP_PORT` | Optional. The local port the proxy forwards to. The default is 3000. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Optional. Extra addresses that may sign in, separated by commas. Add it under `app` in the compose file. |
| `OTLP_TRACES_URL` | Optional. Sends traces to an OpenTelemetry collector. Add it under `app` in the compose file. |
| `MAIL_TRANSPORT` | `smtp` in production. The default `log` prints password reset and verification links to the app container log, so anyone with log access can take over an account. Set `smtp` before real users sign up. |
| `SMTP_URL` | Required when `MAIL_TRANSPORT=smtp`. An `smtp://` URL for your mail server, such as `smtp://user:password@mail.example.com:587`. |
| `MAIL_FROM` | The address reset and verification mail comes from. Required when `MAIL_TRANSPORT=smtp`. The default is `noreply@localhost`. |

## Start it

```sh
docker compose -f docker-compose.prod.yml up -d --build
```

Compose starts Postgres, runs the migrations, then starts the app. Check `https://app.example.com/api/health`. It answers `{"status":"ok"}`.

Run the same command after you pull a new version. New migrations run before the new app starts. The app restarts, so expect a few seconds of downtime.

## Back up

```sh
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U postgres -Fc app > backup.dump
```

Run it on a schedule and copy the file to another machine.

## Restore

This replaces everything in the current database with the backup.

```sh
docker compose -f docker-compose.prod.yml stop app
docker compose -f docker-compose.prod.yml exec -T db pg_restore -U postgres -d app --clean --if-exists --single-transaction < backup.dump
docker compose -f docker-compose.prod.yml start app
```

On a new server, start the app once first, so that the `ns_app` role exists.

## If something fails

| What you see | What to do |
| --- | --- |
| `Invalid origin` on sign-in | Set `BETTER_AUTH_URL` to the address in the browser, with `https://`. |
| The app container never starts | Read `docker compose -f docker-compose.prod.yml logs migrate`. The app waits for the migrations. |
| `password authentication failed` | The database volume keeps its first password. Change it in Postgres, not only in the environment. |

Undo a release by checking out the previous version and running the start command again. Migrations do not run backwards, so restore a backup when the old version cannot read the new tables.

## Other hosts

Any host that runs a container works. Run `/app/ns-migrate` with `DATABASE_MIGRATE_URL` and `APP_DATABASE_PASSWORD` before each release, then run `/app/ns-server` with `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`.
