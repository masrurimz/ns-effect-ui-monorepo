import { expect, layer } from "@effect/vitest";
import { accessDecisions, invites, projects, seats } from "@ns-effect-ui/db";
import { TestPostgres } from "@ns-effect-ui/db/testing";
import { eq } from "drizzle-orm";
import { DateTime, Effect, Result, Schema } from "effect";
import * as Arr from "effect/Array";
import * as Order from "effect/Order";
import * as Str from "effect/String";

import {
  asUser,
  duringChange,
  forbidden,
  inTenant,
  inTree,
  refusal,
  seedTree,
  since,
  tenantId,
} from "../support/access-tree.ts";

const invite = (userId: string, roleKey = "member") =>
  asUser(userId, (access) =>
    access.createInvite({ email: "New@Example.com", roleKey })
  );

const revoke = (userId: string, id: string) =>
  asUser(userId, (access) => access.revokeInvite({ id }));

const view = (userId: string) => asUser(userId, (access) => access.listMembers);

const listing = (userId: string) =>
  asUser(userId, (access) => access.listPendingInvites);

const encodeUnknownJson = Schema.encodeUnknownResult(
  Schema.fromJsonString(Schema.Unknown)
);

const denied = (resourceId: string, action = "org.invite") => ({
  action,
  after: null,
  decision: "deny",
  resourceId,
  resourceType: "Org",
});

const seatEnd = DateTime.toDateUtc(DateTime.makeUnsafe("2020-01-02T00:00:00Z"));

const storedInvites = inTenant((db) => db.select().from(invites));

const decisions = inTenant((db) =>
  db
    .select({
      action: accessDecisions.action,
      after: accessDecisions.after,
      decision: accessDecisions.decision,
      resourceId: accessDecisions.resourceId,
      resourceType: accessDecisions.resourceType,
      subjectId: accessDecisions.subjectId,
    })
    .from(accessDecisions)
    .orderBy(accessDecisions.action)
);

const seedOfficer = Effect.gen(function* seedWithOfficer() {
  yield* seedTree;
  yield* inTenant((db) =>
    db.insert(seats).values({
      id: "seat-officer",
      orgId: "east",
      roleKey: "officer",
      tenantId,
      userId: "inviter",
      validFrom: since,
    })
  );
});

const recorded = (after: Readonly<Record<string, string>>) =>
  Arr.map(["org.invite", "org.seat.assign_member"], (action) => ({
    action,
    after,
    decision: "allow",
    resourceId: "east",
    resourceType: "Org",
    subjectId: "inviter",
  }));

const placesOf = (userId: string) =>
  Effect.map(view(userId), ({ invitePlaces }) =>
    Arr.map(invitePlaces, (place) => [place.orgId, ...place.assignableRoles])
  );

const inviteTo = (orgId: string) =>
  asUser("inviter", (access) =>
    access.createInvite({
      email: "new@example.com",
      orgId,
      roleKey: "member",
    })
  );

layer(TestPostgres.layer, {
  excludeTestServices: true,
  timeout: "120 seconds",
})("members and invites on Postgres", (it) => {
  it.effect("the member list says what each role may hand out", () =>
    inTree(
      Effect.gen(function* membersByRole() {
        yield* seedOfficer;

        const chair = yield* view("chair");

        expect(chair).toMatchObject({
          assignableRoles: ["chair", "officer", "member"],
          canInvite: true,
          myRoleKey: "chair",
        });

        expect(
          Arr.sort(
            chair.members,
            Order.mapInput(
              Order.make<string>((a, b) => Str.localeCompare(b)(a)),
              (member: (typeof chair.members)[number]) => member.userId
            )
          )
        ).toEqual(
          Arr.map(
            [
              ["chair", "chair"],
              ["eastmember", "member"],
              ["inviter", "officer"],
              ["westmember", "member"],
            ],
            ([id, roleKey]) => ({
              email: `${id}@example.com`,
              name: id,
              roleKey,
              userId: id,
            })
          )
        );

        expect(yield* view("inviter")).toMatchObject({
          assignableRoles: ["member"],
          canInvite: true,
          myRoleKey: "officer",
        });

        expect(yield* view("eastmember")).toMatchObject({
          assignableRoles: [],
          canInvite: false,
          myRoleKey: "member",
        });

        expect(yield* view("invitee")).toMatchObject({
          canInvite: false,
          myRoleKey: "",
        });
      })
    )
  );

  it.effect("invite places cover every open place, the default first", () =>
    inTree(
      Effect.gen(function* everyPlace() {
        yield* seedOfficer;

        const all = ["chair", "officer", "member"];

        expect(yield* placesOf("chair")).toEqual([
          ["root", ...all],
          ["east", ...all],
          ["west", ...all],
        ]);
        expect(yield* placesOf("inviter")).toEqual([["east", "member"]]);
        expect(yield* placesOf("eastmember")).toEqual([]);

        yield* inTenant((db) =>
          db.insert(projects).values({
            archivedAt: seatEnd,
            ledgerPath: "root.west",
            note: "",
            orgId: "west",
            ownerId: "chair",
            tenantId,
          })
        );

        expect(yield* placesOf("chair")).toEqual([
          ["root", ...all],
          ["east", ...all],
        ]);
      })
    )
  );

  it.effect("a root member who chairs a team invites into that team only", () =>
    inTree(
      Effect.gen(function* teamChair() {
        yield* seedTree;
        yield* inTenant((db) =>
          db.insert(seats).values([
            {
              id: "seat-low-root",
              orgId: "root",
              roleKey: "member",
              tenantId,
              userId: "inviter",
              validFrom: since,
            },
            {
              id: "seat-low-east",
              orgId: "east",
              roleKey: "chair",
              tenantId,
              userId: "inviter",
              validFrom: since,
            },
          ])
        );

        const seen = yield* view("inviter");

        expect(seen.canInvite).toBe(false);
        expect(Arr.map(seen.invitePlaces, (place) => place.name)).toEqual([
          "East",
        ]);

        yield* inviteTo("east");

        expect((yield* refusal(inviteTo("west"))).tag).toBe("Forbidden");
        expect(Arr.map(yield* storedInvites, (row) => row.targetOrgId)).toEqual(
          ["east"]
        );
        expect(
          Arr.map(yield* listing("inviter"), (row) => [row.email, row.place])
        ).toEqual([["new@example.com", "East"]]);
      })
    )
  );

  it.effect("a person with two seats is listed once, by the higher seat", () =>
    inTree(
      Effect.gen(function* twoSeats() {
        yield* seedTree;
        yield* inTenant((db) =>
          db.insert(seats).values({
            id: "seat-chair-east",
            orgId: "east",
            roleKey: "member",
            tenantId,
            userId: "chair",
            validFrom: since,
          })
        );

        const { members } = yield* view("chair");

        expect(
          Arr.map(
            Arr.filter(members, (member) => member.userId === "chair"),
            (member) => member.roleKey
          )
        ).toEqual(["chair"]);
      })
    )
  );

  it.effect("sending and revoking an invite are recorded with the invite", () =>
    inTree(
      Effect.gen(function* recordedInvite() {
        yield* seedOfficer;
        yield* invite("inviter");

        const [stored] = yield* storedInvites;
        const id = stored?.id ?? "";

        expect(yield* decisions).toEqual(
          recorded({
            email: "new@example.com",
            inviteId: id,
            roleKey: "member",
          })
        );

        yield* inTenant((db) => db.delete(accessDecisions));

        expect(yield* revoke("inviter", id)).toBe(true);
        expect(yield* decisions).toEqual(recorded({ inviteId: id }));

        yield* inTenant((db) => db.delete(accessDecisions));

        expect(yield* revoke("inviter", id)).toBe(false);
        expect(yield* decisions).toEqual([]);
      })
    )
  );

  it.effect("a caller without the right neither sends, lists nor revokes", () =>
    inTree(
      Effect.gen(function* refusedInvites() {
        yield* seedOfficer;
        yield* invite("inviter");

        const [stored] = yield* storedInvites;
        const id = stored?.id ?? "";

        yield* inTenant((db) => db.delete(accessDecisions));

        expect((yield* refusal(invite("eastmember"))).tag).toBe("Forbidden");
        expect((yield* refusal(listing("eastmember"))).tag).toBe("Forbidden");
        expect((yield* refusal(revoke("eastmember", id))).tag).toBe(
          "Forbidden"
        );

        expect(yield* decisions).toEqual(
          Array.from({ length: 3 }, () => ({
            ...denied("east"),
            subjectId: "eastmember",
          }))
        );

        yield* inTenant((db) => db.delete(accessDecisions));

        expect(yield* refusal(invite("invitee"))).toEqual(
          forbidden("org:no-seat")
        );
        expect(yield* refusal(listing("invitee"))).toEqual(
          forbidden("org:no-seat")
        );

        expect(yield* decisions).toEqual(
          Array.from({ length: 2 }, () => ({
            ...denied(tenantId),
            subjectId: "invitee",
          }))
        );

        yield* inTenant((db) => db.delete(accessDecisions));

        expect((yield* refusal(invite("inviter", "chair"))).tag).toBe(
          "Forbidden"
        );

        expect(yield* decisions).toEqual([
          { ...denied("east", "org.seat.assign_chair"), subjectId: "inviter" },
        ]);

        const after = yield* storedInvites;

        expect(after).toHaveLength(1);
        expect(after[0]?.revokedAt).toBeNull();
      })
    )
  );

  it.effect("an officer's refused revoke of a chair invite is recorded", () =>
    inTree(
      Effect.gen(function* refusedRevoke() {
        yield* seedTree;
        yield* inTenant((db) =>
          db.insert(seats).values({
            id: "seat-root-officer",
            orgId: "root",
            roleKey: "officer",
            tenantId,
            userId: "inviter",
            validFrom: since,
          })
        );
        yield* invite("chair", "chair");

        const [stored] = yield* storedInvites;

        yield* inTenant((db) => db.delete(accessDecisions));

        expect((yield* refusal(revoke("inviter", stored?.id ?? ""))).tag).toBe(
          "Forbidden"
        );
        expect(yield* decisions).toEqual([
          { ...denied("root", "org.seat.assign_chair"), subjectId: "inviter" },
        ]);
      })
    )
  );

  it.effect("an unknown role or invite is refused", () =>
    inTree(
      Effect.gen(function* unknownInputs() {
        yield* seedOfficer;

        expect((yield* refusal(invite("chair", "owner"))).tag).toBe(
          "InviteRejected"
        );
        expect((yield* refusal(revoke("chair", "invite-gone"))).tag).toBe(
          "NotFound"
        );
        expect(yield* storedInvites).toEqual([]);
      })
    )
  );

  it.effect(
    "an invite is withdrawn when the server has no public address",
    () =>
      inTree(
        Effect.gen(function* noAddress() {
          yield* seedOfficer;

          expect((yield* refusal(invite("chair"))).tag).toBe(
            "InviteMailFailed"
          );

          const [stored] = yield* storedInvites;

          expect(stored?.revokedAt).not.toBeNull();

          const expectedAfter = encodeUnknownJson({ inviteId: stored?.id });

          const withdrawal = Arr.filter(yield* decisions, (row) => {
            const after = encodeUnknownJson(row.after);

            return (
              Result.isSuccess(after) &&
              Result.isSuccess(expectedAfter) &&
              after.success === expectedAfter.success
            );
          });

          expect(withdrawal).toEqual(
            Arr.map(["org.invite", "org.seat.assign_member"], (action) => ({
              action,
              after: { inviteId: stored?.id },
              decision: "allow",
              resourceId: "root",
              resourceType: "Org",
              subjectId: "chair",
            }))
          );
        }),
        null
      )
  );

  it.effect("an invite waits for the invitee's seat to end, then is sent", () =>
    inTree(
      Effect.gen(function* inviteeLeaving() {
        yield* seedTree;

        const inviteWest = asUser("chair", (access) =>
          access.createInvite({
            email: "westmember@example.com",
            roleKey: "member",
          })
        );

        expect((yield* refusal(inviteWest)).tag).toBe("InviteRejected");

        yield* duringChange(
          (db) =>
            db
              .update(seats)
              .set({ validTo: seatEnd })
              .where(eq(seats.id, "seat-west"))
              .pipe(Effect.orDie),
          inviteWest
        );

        expect(Arr.map(yield* storedInvites, ({ email }) => email)).toEqual([
          "westmember@example.com",
        ]);
      })
    )
  );
});
