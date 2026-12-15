"use strict";
const fs = require("fs");
const path = require("path");
const { createTestD1 } = require("../helpers/d1Shim");
const { normalizeGuildId } = require("../../workers/sync/src/gw2");

const GID = "4BBB52AA-D768-4FC6-8EDE-C299F2822F0F";

describe("gw2 helper", () => {
  test("normalizeGuildId upper-cases and rejects junk", () => {
    expect(normalizeGuildId(" " + GID.toLowerCase() + " ")).toBe(GID);
    expect(normalizeGuildId("nope")).toBeNull();
    expect(normalizeGuildId(5)).toBeNull();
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
