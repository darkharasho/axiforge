"use strict";

const path = require("node:path");
const fs = require("node:fs/promises");
const os = require("node:os");
const {
  SETTINGS_FORMAT,
  EXCLUDED_KEYS,
  buildSettingsExport,
  parseSettingsImport,
} = require("../../src/main/settingsBackup");
const { BuildStore } = require("../../src/main/buildStore");

const SAMPLE = {
  "appearance.theme": "amber",
  "discord.compWebhooks": [{ name: "Raid", url: "https://discord.com/api/webhooks/1/abc" }],
  "library.viewMode": "table",
  windowBounds: { x: 1, y: 2, width: 800, height: 600 },
  lastSeenVersion: "1.7.4",
};

describe("buildSettingsExport", () => {
  test("wraps settings in a versioned envelope", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const out = buildSettingsExport(SAMPLE, now);
    expect(out.format).toBe(SETTINGS_FORMAT);
    expect(out.version).toBe(1);
    expect(out.exportedAt).toBe("2026-12-02T10:00:00.000Z");
    expect(out.settings["appearance.theme"]).toBe("amber");
    expect(out.settings["discord.compWebhooks"]).toEqual(SAMPLE["discord.compWebhooks"]);
    expect(out.settings["library.viewMode"]).toBe("table");
  });

  test("drops machine-local keys", () => {
    const out = buildSettingsExport(SAMPLE);
    for (const key of EXCLUDED_KEYS) expect(out.settings).not.toHaveProperty(key);
    expect(EXCLUDED_KEYS).toEqual(expect.arrayContaining(["windowBounds", "lastSeenVersion"]));
  });

  test("does not mutate the input", () => {
    const input = { ...SAMPLE };
    buildSettingsExport(input);
    expect(input).toEqual(SAMPLE);
  });

  test("tolerates empty or missing settings", () => {
    expect(buildSettingsExport(null).settings).toEqual({});
    expect(buildSettingsExport(undefined).settings).toEqual({});
  });
});

describe("parseSettingsImport", () => {
  test("round-trips an export", () => {
    const text = JSON.stringify(buildSettingsExport(SAMPLE));
    const settings = parseSettingsImport(text);
    expect(settings["appearance.theme"]).toBe("amber");
    expect(settings).not.toHaveProperty("windowBounds");
  });

  test("strips excluded keys even if a hand-edited file includes them", () => {
    const text = JSON.stringify({ format: SETTINGS_FORMAT, version: 1, settings: SAMPLE });
    const settings = parseSettingsImport(text);
    expect(settings).not.toHaveProperty("windowBounds");
    expect(settings).not.toHaveProperty("lastSeenVersion");
  });

  test("rejects invalid JSON", () => {
    expect(() => parseSettingsImport("{not json")).toThrow(/not a valid/i);
  });

  test("rejects files that are not AxiForge settings", () => {
    expect(() => parseSettingsImport(JSON.stringify({ builds: [] }))).toThrow(/not an AxiForge settings/i);
    expect(() => parseSettingsImport(JSON.stringify([1, 2]))).toThrow(/not an AxiForge settings/i);
  });

  test("rejects newer format versions", () => {
    const text = JSON.stringify({ format: SETTINGS_FORMAT, version: 99, settings: {} });
    expect(() => parseSettingsImport(text)).toThrow(/newer version/i);
  });

  test("rejects a non-object settings payload", () => {
    const text = JSON.stringify({ format: SETTINGS_FORMAT, version: 1, settings: [] });
    expect(() => parseSettingsImport(text)).toThrow(/not an AxiForge settings/i);
  });
});

describe("BuildStore settings bulk access", () => {
  let dir;
  let store;
  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "axiforge-settings-"));
    store = new BuildStore(dir);
    await store.init();
  });
  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  test("getAllSettings returns every stored key", async () => {
    await store.setSetting("a", 1);
    await store.setSetting("b", { c: 2 });
    expect(await store.getAllSettings()).toEqual({ a: 1, b: { c: 2 } });
  });

  test("mergeSettings overwrites given keys and keeps the rest", async () => {
    await store.setSetting("windowBounds", { x: 5 });
    await store.setSetting("appearance.theme", "blue");
    await store.mergeSettings({ "appearance.theme": "amber", "library.viewMode": "grid" });
    expect(await store.getAllSettings()).toEqual({
      windowBounds: { x: 5 },
      "appearance.theme": "amber",
      "library.viewMode": "grid",
    });
  });
});
