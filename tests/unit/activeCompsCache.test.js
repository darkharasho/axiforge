"use strict";

// The renderer's cache of which team comps are active, and the toggle that runs
// the "some builds aren't in this team" prompt before marking one.

jest.mock("../../src/renderer/modules/confirm-modal.js", () => ({ showConfirmModal: jest.fn() }));

const TEAM = "team-1";

function makeApi(overrides = {}) {
  return {
    listActiveComps: jest.fn().mockResolvedValue({ compIds: [] }),
    setCompActive: jest.fn().mockResolvedValue(null),
    compOutsideBuilds: jest.fn().mockResolvedValue([]),
    copyCompBuildsIntoTeam: jest.fn().mockResolvedValue({ copied: 0 }),
    ...overrides,
  };
}

let mod;
let confirm;

beforeEach(() => {
  jest.resetModules();
  confirm = require("../../src/renderer/modules/confirm-modal.js");
  mod = require("../../src/renderer/modules/comps/active-comps.js");
});

afterEach(() => {
  delete global.window;
});

describe("active-comps cache", () => {
  test("after refreshActive, isActive reflects listActiveComps", async () => {
    global.window = { desktopApi: makeApi({
      listActiveComps: jest.fn(async (teamId) => ({ compIds: teamId === TEAM ? ["c1", "c2"] : [] })),
    }) };
    expect(mod.isActive(TEAM, "c1")).toBe(false);
    await mod.refreshActive([TEAM, "team-2"]);
    expect(window.desktopApi.listActiveComps).toHaveBeenCalledWith(TEAM);
    expect(window.desktopApi.listActiveComps).toHaveBeenCalledWith("team-2");
    expect(mod.isActive(TEAM, "c1")).toBe(true);
    expect(mod.isActive(TEAM, "c2")).toBe(true);
    expect(mod.isActive(TEAM, "c3")).toBe(false);
    expect(mod.isActive("team-2", "c1")).toBe(false);
  });

  test("a team that drops out of the list is forgotten; a failed read keeps what was known", async () => {
    const listActiveComps = jest.fn().mockResolvedValue({ compIds: ["c1"] });
    global.window = { desktopApi: makeApi({ listActiveComps }) };
    await mod.refreshActive([TEAM]);
    listActiveComps.mockRejectedValueOnce(new Error("offline"));
    await mod.refreshActive([TEAM]);
    expect(mod.isActive(TEAM, "c1")).toBe(true);
    await mod.refreshActive([]);
    expect(mod.isActive(TEAM, "c1")).toBe(false);
  });

  test("toggling on a comp with no outside builds sets it active without asking", async () => {
    global.window = { desktopApi: makeApi() };
    const seen = jest.fn();
    mod.onActiveChange(seen);
    const on = await mod.toggleActive({ id: "c1" }, TEAM);
    expect(on).toBe(true);
    expect(window.desktopApi.compOutsideBuilds).toHaveBeenCalledWith("c1");
    expect(confirm.showConfirmModal).not.toHaveBeenCalled();
    expect(window.desktopApi.setCompActive).toHaveBeenCalledWith(TEAM, "c1", true);
    expect(window.desktopApi.copyCompBuildsIntoTeam).not.toHaveBeenCalled();
    expect(mod.isActive(TEAM, "c1")).toBe(true);
    expect(seen).toHaveBeenCalled();
  });

  test("with outside builds and the prompt cancelled, nothing is copied or set", async () => {
    global.window = { desktopApi: makeApi({
      compOutsideBuilds: jest.fn().mockResolvedValue([{ id: "b1", title: "Firebrand" }, { id: "b2", title: "Scourge" }]),
    }) };
    confirm.showConfirmModal.mockResolvedValue(false);
    const on = await mod.toggleActive({ id: "c1" }, TEAM);
    expect(on).toBe(false);
    expect(confirm.showConfirmModal).toHaveBeenCalledTimes(1);
    const opts = confirm.showConfirmModal.mock.calls[0][0];
    expect(opts.title).toBe("2 builds aren't in this team. Copy them in?");
    expect(opts.confirmLabel).toBe("Copy and make active");
    expect(opts.cancelLabel).toBe("Cancel");
    expect(window.desktopApi.copyCompBuildsIntoTeam).not.toHaveBeenCalled();
    expect(window.desktopApi.setCompActive).not.toHaveBeenCalled();
    expect(mod.isActive(TEAM, "c1")).toBe(false);
  });

  test("with outside builds and the prompt accepted, builds are copied, then the comp is set", async () => {
    const order = [];
    global.window = { desktopApi: makeApi({
      compOutsideBuilds: jest.fn().mockResolvedValue([{ id: "b1", title: "Firebrand" }]),
      copyCompBuildsIntoTeam: jest.fn(async () => { order.push("copy"); return { copied: 1 }; }),
      setCompActive: jest.fn(async () => { order.push("set"); return null; }),
    }) };
    confirm.showConfirmModal.mockResolvedValue(true);
    const on = await mod.toggleActive({ id: "c1" }, TEAM);
    expect(on).toBe(true);
    expect(confirm.showConfirmModal.mock.calls[0][0].title).toBe("1 build isn't in this team. Copy it in?");
    expect(order).toEqual(["copy", "set"]);
    expect(window.desktopApi.copyCompBuildsIntoTeam).toHaveBeenCalledWith("c1");
    expect(window.desktopApi.setCompActive).toHaveBeenCalledWith(TEAM, "c1", true);
    expect(mod.isActive(TEAM, "c1")).toBe(true);
  });

  test("toggling an active comp turns it off without checking builds", async () => {
    global.window = { desktopApi: makeApi({ listActiveComps: jest.fn().mockResolvedValue({ compIds: ["c1"] }) }) };
    await mod.refreshActive([TEAM]);
    const on = await mod.toggleActive({ id: "c1" }, TEAM);
    expect(on).toBe(false);
    expect(window.desktopApi.compOutsideBuilds).not.toHaveBeenCalled();
    expect(window.desktopApi.setCompActive).toHaveBeenCalledWith(TEAM, "c1", false);
    expect(mod.isActive(TEAM, "c1")).toBe(false);
  });

  test("a refused set leaves the cache alone and rethrows the server's message", async () => {
    global.window = { desktopApi: makeApi({
      setCompActive: jest.fn().mockRejectedValue(new Error("You can't see every build in this comp.")),
    }) };
    await expect(mod.toggleActive({ id: "c1" }, TEAM)).rejects.toThrow("You can't see every build in this comp.");
    expect(mod.isActive(TEAM, "c1")).toBe(false);
  });

  test("a personal comp (no team) is never set", async () => {
    global.window = { desktopApi: makeApi() };
    expect(await mod.toggleActive({ id: "c1" }, null)).toBe(false);
    expect(window.desktopApi.setCompActive).not.toHaveBeenCalled();
  });
});

describe("active-comps ordering", () => {
  test("a refresh that lands after a newer toggle doesn't undo it", async () => {
    let release;
    const listActiveComps = jest.fn(() => new Promise((r) => { release = () => r({ compIds: [] }); }));
    global.window = { desktopApi: makeApi({ listActiveComps }) };
    const pending = mod.refreshActive([TEAM]);
    await mod.toggleActive({ id: "c1" }, TEAM);
    release();
    await pending;
    expect(mod.isActive(TEAM, "c1")).toBe(true);
  });
});
