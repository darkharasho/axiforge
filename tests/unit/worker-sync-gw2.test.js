"use strict";
const fs = require("fs");
const path = require("path");
const { createTestD1 } = require("../helpers/d1Shim");
const { normalizeGuildId, fetchAccountGuilds, fetchGuildInfo, Gw2Error } = require("../../workers/sync/src/gw2");

const GID = "4BBB52AA-D768-4FC6-8EDE-C299F2822F0F";
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

describe("gw2 helper", () => {
  test("normalizeGuildId upper-cases and rejects junk", () => {
    expect(normalizeGuildId(" " + GID.toLowerCase() + " ")).toBe(GID);
    expect(normalizeGuildId("nope")).toBeNull();
    expect(normalizeGuildId(5)).toBeNull();
  });

  test("fetchAccountGuilds sends the bearer token and normalizes ids", async () => {
    const fetchImpl = jest.fn(async () => res(200, { guilds: [GID.toLowerCase()] }));
    expect(await fetchAccountGuilds("tok", { fetchImpl })).toEqual([GID]);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.guildwars2.com/v2/account");
    expect(init.headers.Authorization).toBe("Bearer tok");
  });

  test("401 and 403 are invalid_token", async () => {
    for (const s of [401, 403]) {
      await expect(fetchAccountGuilds("t", { fetchImpl: async () => res(s, {}) }))
        .rejects.toMatchObject({ code: "invalid_token" });
    }
  });

  test("500 and network errors are unavailable", async () => {
    await expect(fetchAccountGuilds("t", { fetchImpl: async () => res(500, {}) }))
      .rejects.toMatchObject({ code: "unavailable" });
    await expect(fetchAccountGuilds("t", { fetchImpl: async () => { throw new Error("boom"); } }))
      .rejects.toBeInstanceOf(Gw2Error);
  });

  test("fetchGuildInfo returns name and tag, tag null when absent", async () => {
    const f = jest.fn(async () => res(200, { name: "Axi", tag: "AXI" }));
    expect(await fetchGuildInfo(GID, { fetchImpl: f })).toEqual({ name: "Axi", tag: "AXI" });
    expect(f.mock.calls[0][0]).toBe("https://api.guildwars2.com/v2/guild/" + GID);
    expect(await fetchGuildInfo(GID, { fetchImpl: async () => res(200, { name: "Axi" }) }))
      .toEqual({ name: "Axi", tag: null });
    await expect(fetchGuildInfo(GID, { fetchImpl: async () => res(404, {}) }))
      .rejects.toMatchObject({ code: "unavailable" });
  });

  test("0009 applies twice without error", async () => {
    // applyMigrations replays every file and is not idempotent as a whole
    // (older migrations add columns), so re-run 0009 itself.
    const db = createTestD1();
    await db.applyMigrations();
    const sql = fs.readFileSync(path.join(__dirname, "../../workers/sync/migrations/0009_guild_comps.sql"), "utf8");
    await db.exec(sql);
    expect((await db.prepare("SELECT name FROM sqlite_master WHERE name IN ('team_guilds','active_comps','team_guilds_guild')").all()).results).toHaveLength(3);
  });
});
