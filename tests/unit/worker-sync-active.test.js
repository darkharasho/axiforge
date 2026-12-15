"use strict";
const active = require("../../workers/sync/src/activeComps");
const { ROUTES } = require("../../workers/sync/src/router");
const { createTestD1 } = require("../helpers/d1Shim");

const TEAM = "team-1";
const NOW = "2026-08-21T12:00:00.000Z";

async function setup() {
  const db = createTestD1();
  await db.applyMigrations();
  for (const id of ["u-mem", "u-other"]) {
    await db.prepare("INSERT INTO users (id, display_name, avatar_url, created_at) VALUES (?, ?, NULL, ?)").bind(id, id, NOW).run();
  }
  for (const t of ["team-1", "team-2"]) {
    await db.prepare("INSERT INTO teams (id, name, invite_code, seq, created_by, created_at) VALUES (?, 'EWW', ?, 0, 'u-mem', ?)").bind(t, "C" + t, NOW).run();
  }
  await db.prepare("INSERT INTO memberships (team_id, user_id, role, joined_at) VALUES (?, 'u-mem', 'member', ?)").bind(TEAM, NOW).run();
  const env = { SYNC_DB: db };
  const as = (id) => ({ user: { id, login: id, displayName: id, avatarUrl: null } });
  let seq = 0;
  const item = (team, id, type, body, deleted = 0) =>
    db.prepare("INSERT INTO items (team_id, id, type, parent_id, body, version, seq, deleted, created_by, updated_by, updated_at) VALUES (?, ?, ?, NULL, ?, 1, ?, ?, 'u-mem', 'u-mem', ?)")
      .bind(team, id, type, body === null ? null : JSON.stringify(body), ++seq, deleted, NOW).run();
  return { env, db, item, member: as("u-mem"), other: as("u-other") };
}

const P = (compId) => ({ teamId: TEAM, compId });
const r = (m) => new Request("https://x/api/sync/teams/team-1/active", { method: m });
const list = (c, who) => active.listActive(r("GET"), c.env, {}, who, P());
const set = (c, who, id) => active.setActive(r("PUT"), c.env, {}, who, P(id));
const clear = (c, who, id) => active.clearActive(r("DELETE"), c.env, {}, who, P(id));

describe("active comps", () => {
  test("non-member gets 404", async () => {
    const c = await setup();
    await c.item(TEAM, "c1", "comp", { buildIds: [] });
    expect((await list(c, c.other)).status).toBe(404);
    expect((await set(c, c.other, "c1")).status).toBe(404);
    expect((await clear(c, c.other, "c1")).status).toBe(404);
  });

  test("set, list two at once, clear (idempotent)", async () => {
    const c = await setup();
    await c.item(TEAM, "b1", "build", {});
    await c.item(TEAM, "c1", "comp", { buildIds: ["b1"] });
    await c.item(TEAM, "c2", "comp", { buildIds: [] });
    expect((await set(c, c.member, "c1")).status).toBe(204);
    expect((await set(c, c.member, "c1")).status).toBe(204);
    expect((await set(c, c.member, "c2")).status).toBe(204);
    expect((await (await list(c, c.member)).json()).compIds.sort()).toEqual(["c1", "c2"]);
    expect((await clear(c, c.member, "c1")).status).toBe(204);
    expect((await clear(c, c.member, "c1")).status).toBe(204);
    expect(await (await list(c, c.member)).json()).toEqual({ compIds: ["c2"] });
  });

  test("a personal build id gives 409 listing exactly that id", async () => {
    const c = await setup();
    await c.item(TEAM, "b1", "build", {});
    await c.item(TEAM, "c1", "comp", { buildIds: ["b1", "personal-1"] });
    const res = await set(c, c.member, "c1");
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: { code: "conflict", message: "Some builds aren't in this team.", buildIds: ["personal-1"] } });
    expect(await (await list(c, c.member)).json()).toEqual({ compIds: [] });
  });

  test("a build living in another team gives 409; a deleted build too", async () => {
    const c = await setup();
    await c.item("team-2", "bx", "build", {});
    await c.item(TEAM, "bd", "build", {}, 1);
    await c.item(TEAM, "c1", "comp", { buildIds: ["bx", "bd"] });
    const res = await set(c, c.member, "c1");
    expect(res.status).toBe(409);
    expect((await res.json()).error.buildIds).toEqual(["bx", "bd"]);
  });

  test("a deleted comp gives 404 on set and is missing from the list", async () => {
    const c = await setup();
    await c.item(TEAM, "c1", "comp", { buildIds: [] });
    await set(c, c.member, "c1");
    await c.db.prepare("UPDATE items SET deleted = 1 WHERE id = 'c1'").run();
    expect((await set(c, c.member, "c1")).status).toBe(404);
    expect(await (await list(c, c.member)).json()).toEqual({ compIds: [] });
  });

  test("a build id is not a comp; unparsable body counts as no builds", async () => {
    const c = await setup();
    await c.item(TEAM, "b1", "build", {});
    await c.db.prepare("INSERT INTO items (team_id, id, type, body, version, seq, deleted, created_by, updated_by, updated_at) VALUES (?, 'c9', 'comp', '{nope', 1, 99, 0, 'u-mem', 'u-mem', ?)").bind(TEAM, NOW).run();
    expect((await set(c, c.member, "b1")).status).toBe(404);
    expect((await set(c, c.member, "c9")).status).toBe(204);
  });

  test("routes are registered", () => {
    const has = (m, p) => ROUTES.some(([mm, re]) => mm === m && re.test(p));
    expect(has("GET", "/teams/t/active")).toBe(true);
    expect(has("PUT", "/teams/t/active/c")).toBe(true);
    expect(has("DELETE", "/teams/t/active/c")).toBe(true);
  });
});
