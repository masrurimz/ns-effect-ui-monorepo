FROM oven/bun:1.5.0 AS build
WORKDIR /repo
COPY . .
RUN bun install --frozen-lockfile
RUN bun run build:server && bun run build:migrate

FROM gcr.io/distroless/cc-debian12:nonroot
# Better Auth limits sign-in attempts only when NODE_ENV is production.
ENV NODE_ENV=production PORT=3000
COPY --from=build /repo/dist/ns-server /repo/dist/ns-migrate /app/
EXPOSE 3000
CMD ["/app/ns-server"]
