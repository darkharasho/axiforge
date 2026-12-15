"use strict";
const { handleSync } = require("../../workers/sync/src/router");
const { createTestD1, createTestKV } = require("../helpers/d1Shim");

const NOW = "2026-08-21T12:00:00.000Z";
const G1 = "AAAAAAAA-0000-0000-0000-000000000001";
const G2 = "BBBBBBBB-0000-0000-0000-000000000002";

async function setup(accountGuilds = [G1.toLowerCase()]) {
  const db = createTestD1();
  await db.applyMigrations();
  await db.prepare("INSERT INTO users (id, display_name, avatar_url, created_at) VALUES ('u', 'u', NULL, ?)").bind(NOW).run();
  for (const t of ["T", "U"]) {
    await db.prepare("INSERT INTO teams (id, name, invite_code, seq, created_by, created_at) VALUES (?, ?, ?, 0, 'u', ?)").bind(t, "Team " + t, "C" + t, NOW).run();
  }
  const env = { SYNC_DB: db, SYNC_RL: createTestKV() };
  let seq = 0;
  const item = (team, id, type, body, deleted = 0) =>
    db.prepare("INSERT INTO items (team_id, id, type, parent_id, body, version, seq, deleted, created_by, updated_by, updated_at) VALUES (?, ?, ?, NULL, ?, 1, ?, ?, 'u', 'u', ?)")
      .bind(team, id, type, JSON.stringify(body), ++seq, deleted, NOW).run();
  const link = (team, gid, name = "Guild " + gid.slice(0, 2), tag = "TAG") =>
    db.prepare("INSERT INTO team_guilds (team_id, guild_id, guild_name, guild_tag, linked_by, linked_at) VALUES (?, ?, ?, ?, 'u', ?)").bind(team, gid, name, tag, NOW).run();
  const activate = (team, comp) =>
    db.prepare("INSERT INTO active_comps (team_id, comp_id, set_by, set_at) VALUES (?, ?, 'u', ?)").bind(team, comp, NOW).run();
  const calls = { n: 0 };
  const deps = {
    now: () => Date.parse(NOW),
    fetchImpl: async () => {
      calls.n++;
      return new Response(JSON.stringify({ guilds: accountGuilds }), { status: 200 });
    },
  };
  return { env, db, item, link, activate, deps, calls };
}

const get = (c, headers = { "X-GW2-Token": "tok-1" }, deps) =>
  handleSync(new Request("https://x/api/sync/guild-comps", { headers }), c.env, deps || c.deps);
const cors = (res) => {
  expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
  expect(res.headers.get("Access-Control-Allow-Headers")).toBe("X-GW2-Token");
  expect(res.headers.get("Access-Control-Allow-Methods")).toBe("GET, OPTIONS");
  expect(res.headers.get("Access-Control-Max-Age")).toBe("86400");
};

async function seedBasic(c) {
  await c.item("T", "b1", "build", { name: "Heal", publishedKey: "secret", publishedAt: "x", profession: "Guardian" });
  await c.item("T", "b2", "build", { name: "Dps" });
  await c.item("T", "c1", "comp", { name: "Zerg", gameMode: "wvw", notes: "n", partyLines: [], categories: [], buildIds: ["b1", "b2"], buildColors: { b1: "#fff" } });
  await c.item("T", "c2", "comp", { name: "Inactive", buildIds: [] });
  await c.link("T", G1);
  await c.activate("T", "c1");
}

describe("GET /guild-comps", () => {
  test("OPTIONS answers 204 with CORS", async () => {
    const c = await setup();
    const res = await handleSync(new Request("https://x/api/sync/guild-comps", { method: "OPTIONS" }), c.env, c.deps);
    expect(res.status).toBe(204);
    cors(res);
  });

  test("missing header gives 401 unauthorized with CORS", async () => {
    const c = await setup();
    const res = await get(c, {});
    expect(res.status).toBe(401);
    expect((await res.json()).error).toEqual({ code: "unauthorized", message: "Add a GW2 API key in AxiDPS." });
    cors(res);
    expect(c.calls.n).toBe(0);
  });

  test("GW2 401 gives 401 invalid_token with CORS", async () => {
    const c = await setup();
    const res = await get(c, { "X-GW2-Token": "bad" }, { ...c.deps, fetchImpl: async () => new Response("{}", { status: 401 }) });
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("invalid_token");
    cors(res);
  });

  test("GW2 outage gives 502 with CORS", async () => {
    const c = await setup();
    const res = await get(c, { "X-GW2-Token": "t" }, { ...c.deps, fetchImpl: async () => new Response("{}", { status: 500 }) });
    expect(res.status).toBe(502);
    cors(res);
  });

  test("returns active comps with their builds, no published keys, no inactive comps", async () => {
    const c = await setup();
    await seedBasic(c);
    const res = await get(c);
    expect(res.status).toBe(200);
    cors(res);
    const body = await res.json();
    expect(body.guilds).toEqual([{ guildId: G1, name: "Guild AA", tag: "TAG" }]);
    expect(body.teams).toHaveLength(1);
    const t = body.teams[0];
    expect(t).toMatchObject({ teamId: "T", teamName: "Team T", guildIds: [G1] });
    expect(t.comps).toHaveLength(1);
    expect(t.comps[0]).toMatchObject({ id: "c1", name: "Zerg", gameMode: "wvw", notes: "n", buildIds: ["b1", "b2"], buildColors: { b1: "#fff" }, updatedAt: NOW });
    expect(Object.keys(t.comps[0].builds).sort()).toEqual(["b1", "b2"]);
    expect(t.comps[0].builds.b1).toEqual({ name: "Heal", profession: "Guardian" });
  });

  test("a team linked to two of the caller's guilds is listed once", async () => {
    const c = await setup([G1, G2]);
    await seedBasic(c);
    await c.link("T", G2);
    const body = await (await get(c)).json();
    expect(body.guilds.map((g) => g.guildId).sort()).toEqual([G1, G2]);
    expect(body.teams).toHaveLength(1);
    expect(body.teams[0].guildIds.sort()).toEqual([G1, G2]);
    expect(body.teams[0].comps).toHaveLength(1);
  });

  test("guilds the caller is not in are not returned", async () => {
    const c = await setup();
    await seedBasic(c);
    await c.item("U", "cu", "comp", { name: "Other", buildIds: [] });
    await c.link("U", G2);
    await c.activate("U", "cu");
    const body = await (await get(c)).json();
    expect(body.teams.map((t) => t.teamId)).toEqual(["T"]);
    expect(body.guilds.map((g) => g.guildId)).toEqual([G1]);
  });

  test("a build moved out of the team is missing from builds but kept in buildIds", async () => {
    const c = await setup();
    await seedBasic(c);
    await c.db.prepare("UPDATE items SET deleted = 1 WHERE team_id = 'T' AND id = 'b2'").run();
    const comp = (await (await get(c)).json()).teams[0].comps[0];
    expect(comp.buildIds).toEqual(["b1", "b2"]);
    expect(Object.keys(comp.builds)).toEqual(["b1"]);
  });

  test("a build with the same id in another team is not returned", async () => {
    const c = await setup();
    await seedBasic(c);
    await c.db.prepare("DELETE FROM items WHERE team_id = 'T' AND id = 'b2'").run();
    await c.item("U", "b2", "build", { name: "Foreign" });
    const comp = (await (await get(c)).json()).teams[0].comps[0];
    expect(Object.keys(comp.builds)).toEqual(["b1"]);
  });

  test("second call within 10 minutes does not call GW2 again", async () => {
    const c = await setup();
    await seedBasic(c);
    await get(c);
    await get(c);
    expect(c.calls.n).toBe(1);
    c.env.SYNC_RL._advance(11 * 60 * 1000);
    await get(c, undefined, { ...c.deps, now: () => Date.parse(NOW) + 11 * 60 * 1000 });
    expect(c.calls.n).toBe(2);
  });

  test("31st request in a minute for one token is rate limited, with CORS", async () => {
    const c = await setup();
    let last;
    for (let i = 0; i < 31; i++) last = await get(c);
    expect(last.status).toBe(429);
    expect(last.headers.get("Retry-After")).toBeTruthy();
    cors(last);
  });
});

describe("the builds AxiDPS gets are slim", () => {
  const trait = (id, name) => ({ id, name, icon: "https://render/t.png", description: "A long trait description. ".repeat(10), tier: 2 });
  const skill = (id, name) => ({ id, name, icon: "https://render/s.png", description: "A long skill description. ".repeat(10), slot: "Utility", type: "Utility", specialization: 0 });
  const fullBuild = () => ({
    id: "b1", version: 2, title: "Quickness firebrand", profession: "Guardian", gameMode: "wvw", notes: "Stack on tag.",
    tags: ["wvw"], images: [{ url: "data:image/png;base64,AAAA" }], folderId: "f1", compIds: ["c1"], pinned: true, sortOrder: 4,
    deletedAt: null, trashBatchId: "", trashRoot: false, archivedAt: null, archiveBatchId: "", archiveRoot: false,
    publishedKey: "secret", publishedSlug: "s", buildUrl: "https://x", createdAt: NOW, updatedAt: NOW,
    selectedLegends: ["", ""], selectedPets: { terrestrial1: 0 }, morphSkillIds: [0, 0, 0],
    specializations: [{
      id: 62, name: "Firebrand", elite: true, icon: "https://render/i.png", background: "https://render/bg.png",
      minorTraits: [trait(1, "Minor")], majorChoices: { 1: 2075, 2: 2103, 3: 2159 },
      majorTraitsByTier: { 1: [trait(2075, "Archivist of Whispers")], 2: [trait(2103, "Loremaster")], 3: [] },
      traitChoices: [1, 2, 3],
    }],
    skills: { heal: skill(41714, "Mantra of Solace"), utility: [skill(40915, "Mantra of Potence"), null, skill(9153, "Stand Your Ground!")], elite: skill(29965, "Feel My Wrath!") },
    underwaterSkills: { heal: null, utility: [null, null, null], elite: null },
    equipment: {
      statPackage: "Harrier's", relic: "Relic of the Firebrand", food: "91805", utility: "67530", enrichment: "",
      slots: { head: "Harrier's" }, weapons: { mainhand1: "axe" }, runes: { head: "24836" },
      sigils: { mainhand1: ["24615", ""] }, infusions: { ring1: ["49432", "", ""] },
    },
  });

  test("only the fields the plugin reads, names and ids kept", async () => {
    const c = await setup();
    await c.item("T", "b1", "build", fullBuild());
    await c.item("T", "c1", "comp", { name: "Zerg", buildIds: ["b1"] });
    await c.link("T", G1);
    await c.activate("T", "c1");
    const b = (await (await get(c)).json()).teams[0].comps[0].builds.b1;
    expect(b).toEqual({
      id: "b1", title: "Quickness firebrand", profession: "Guardian", gameMode: "wvw", notes: "Stack on tag.",
      specializations: [{
        id: 62, name: "Firebrand", elite: true, majorChoices: { 1: 2075, 2: 2103, 3: 2159 },
        majorTraitsByTier: { 1: [{ id: 2075, name: "Archivist of Whispers" }], 2: [{ id: 2103, name: "Loremaster" }], 3: [] },
      }],
      skills: {
        heal: { id: 41714, name: "Mantra of Solace" },
        utility: [{ id: 40915, name: "Mantra of Potence" }, null, { id: 9153, name: "Stand Your Ground!" }],
        elite: { id: 29965, name: "Feel My Wrath!" },
      },
      underwaterSkills: { heal: null, utility: [null, null, null], elite: null },
      equipment: {
        slots: { head: "Harrier's" }, weapons: { mainhand1: "axe" }, runes: { head: "24836" },
        sigils: { mainhand1: ["24615", ""] }, infusions: { ring1: ["49432", "", ""] },
        relic: "Relic of the Firebrand", food: "91805", utility: "67530",
      },
    });
    const text = JSON.stringify(b);
    for (const gone of ["description", "icon", "background", "minorTraits", "images", "compIds", "folderId", "tags", "sortOrder", "trash", "archive", "published", "traitChoices"]) {
      expect(text).not.toContain(gone);
    }
    expect(text.length).toBeLessThan(JSON.stringify(fullBuild()).length / 3);
  });
});
