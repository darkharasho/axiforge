"use strict";
const guilds = require("../../workers/sync/src/guilds");
const { ROUTES } = require("../../workers/sync/src/router");
const { createTestD1, createTestKV } = require("../helpers/d1Shim");

const GID = "4BBB52AA-D768-4FC6-8EDE-C299F2822F0F";
const OTHER_GID = "11111111-2222-3333-4444-555555555555";
const TOKEN = "SECRET-TOKEN-1234-abcd";
const TEAM = "team-1";

async function setup() {
  const db = createTestD1();
  await db.applyMigrations();
  const now = "2026-08-21T12:00:00.000Z";
  for (const [id, login] of [["u-owner", "owner"], ["u-mem", "member"], ["u-other", "other"]]) {
    await db.prepare("INSERT INTO users (id, display_name, avatar_url, created_at) VALUES (?, ?, NULL, ?)").bind(id, login, now).run();
    await db.prepare("INSERT INTO identities (provider, provider_user_id, user_id, login) VALUES ('github', ?, ?, ?)").bind(id, id, login).run();
  }
  await db.prepare("INSERT INTO teams (id, name, invite_code, seq, created_by, created_at) VALUES (?, 'EWW', 'CODE', 0, 'u-owner', ?)").bind(TEAM, now).run();
  await db.prepare("INSERT INTO memberships (team_id, user_id, role, joined_at) VALUES (?, 'u-owner', 'owner', ?)").bind(TEAM, now).run();
  await db.prepare("INSERT INTO memberships (team_id, user_id, role, joined_at) VALUES (?, 'u-mem', 'member', ?)").bind(TEAM, now).run();
  const env = { SYNC_DB: db, SYNC_RL: createTestKV() };
  const fetchImpl = jest.fn(async (url) => {
    if (url.endsWith("/account")) return new Response(JSON.stringify({ guilds: [GID.toLowerCase()] }), { status: 200 });
    if (url.includes("/guild/")) return new Response(JSON.stringify({ name: "Dragon's Hoard", tag: "DH" }), { status: 200 });
    return new Response("{}", { status: 404 });
  });
  const deps = { now: () => Date.parse(now), fetchImpl };
  const as = (id, login) => ({ user: { id, login, displayName: login, avatarUrl: null } });
  return { env, deps, db, fetchImpl, owner: as("u-owner", "owner"), member: as("u-mem", "member"), other: as("u-other", "other") };
}

const req = (method, body) => new Request("https://x/api/sync/teams/team-1/guilds", {
  method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
});
const P = { teamId: TEAM };
const link = (ctx, who, body = { guildId: GID, gw2Token: TOKEN }) => guilds.linkGuild(req("POST", body), ctx.env, ctx.deps, who, P);
const list = (ctx, who) => guilds.listGuilds(req("GET"), ctx.env, ctx.deps, who, P);
const unlink = (ctx, who, guildId = GID) => guilds.unlinkGuild(req("DELETE"), ctx.env, ctx.deps, who, { ...P, guildId });

describe("guild links", () => {
  test("non-member gets 404 on all three", async () => {
    const ctx = await setup();
    expect((await list(ctx, ctx.other)).status).toBe(404);
    expect((await link(ctx, ctx.other)).status).toBe(404);
    expect((await unlink(ctx, ctx.other)).status).toBe(404);
  });

  test("a plain member links a guild; it is listed", async () => {
    const ctx = await setup();
    const res = await link(ctx, ctx.member);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({ guildId: GID, name: "Dragon's Hoard", tag: "DH", linkedBy: { id: "u-mem", login: "member" }, linkedAt: expect.any(String) });
    const l = await (await list(ctx, ctx.owner)).json();
    expect(l).toEqual([body]);
    expect(l[0].linkedBy.login).toBe("member");
  });

  test("re-linking is 200 with the existing row", async () => {
    const ctx = await setup();
    const first = await (await link(ctx, ctx.member)).json();
    const again = await link(ctx, ctx.owner);
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(first);
  });

  test("account without the guild → 403, nothing stored", async () => {
    const ctx = await setup();
    const res = await link(ctx, ctx.member, { guildId: OTHER_GID, gw2Token: TOKEN });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("forbidden");
    expect(body.error.message).toBe("Your GW2 account isn't in that guild.");
    expect(await (await list(ctx, ctx.member)).json()).toEqual([]);
  });

  test("GW2 401 → 400 invalid; GW2 down → 502 unavailable", async () => {
    const ctx = await setup();
    ctx.fetchImpl.mockImplementation(async () => new Response("{}", { status: 401 }));
    const bad = await link(ctx, ctx.member);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: { code: "invalid", message: "That GW2 API key was refused." } });
    ctx.fetchImpl.mockImplementation(async () => { throw new Error("down"); });
    const down = await link(ctx, ctx.member);
    expect(down.status).toBe(502);
    expect((await down.json()).error.code).toBe("unavailable");
  });

  test("bad guild id or missing token → 400", async () => {
    const ctx = await setup();
    expect((await link(ctx, ctx.member, { guildId: "nope", gw2Token: TOKEN })).status).toBe(400);
    expect((await link(ctx, ctx.member, { guildId: GID })).status).toBe(400);
    expect((await link(ctx, ctx.member, { gw2Token: TOKEN })).status).toBe(400);
  });

  test("the token never lands in a D1 row", async () => {
    const ctx = await setup();
    await link(ctx, ctx.member);
    const { results } = await ctx.db.prepare("SELECT * FROM team_guilds").all();
    expect(results).toHaveLength(1);
    expect(JSON.stringify(results)).not.toContain(TOKEN);
  });

  test("any member unlinks; missing link → 404", async () => {
    const ctx = await setup();
    await link(ctx, ctx.owner);
    expect((await unlink(ctx, ctx.member, GID.toLowerCase())).status).toBe(204);
    expect(await (await list(ctx, ctx.member)).json()).toEqual([]);
    expect((await unlink(ctx, ctx.member)).status).toBe(404);
  });

  test("10 link attempts per user per minute; the 11th is 429", async () => {
    const ctx = await setup();
    for (let i = 0; i < 10; i += 1) expect((await link(ctx, ctx.member)).status).toBeLessThan(429);
    const res = await link(ctx, ctx.member);
    expect(res.status).toBe(429);
    expect((await res.json()).error.code).toBe("rate_limited");
  });

  test("routes are registered and need auth", () => {
    const find = (m, path) => ROUTES.find(([method, re]) => method === m && re.test(path));
    for (const [m, p] of [["GET", "/teams/t/guilds"], ["POST", "/teams/t/guilds"], ["DELETE", "/teams/t/guilds/G"]]) {
      const r = find(m, p);
      expect(r).toBeTruthy();
      expect(r[3]).toBe(true);
    }
  });
});
