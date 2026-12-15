"use strict";
const { outsideBuildIds, rewireCompBuildIds, copyForTeam, activeConflictMessage } = require("../../src/main/compTeamBuilds");

// Folder ids "A/x" belong to team A; "p/x" is personal.
const teamRootFor = (folderId) => {
  if (!folderId || folderId.startsWith("p/")) return null;
  const t = folderId.split("/")[0];
  return { id: t, teamId: t };
};

describe("outsideBuildIds", () => {
  const comp = { folderId: "A/comps", buildIds: ["same", "personal", "other", "missing"] };
  const builds = [
    { id: "same", folderId: "A/builds" },
    { id: "personal", folderId: "p/builds" },
    { id: "other", folderId: "B/builds" },
  ];
  test("personal and other-team builds are outside; same-team is not", () => {
    expect(outsideBuildIds(comp, builds, [], teamRootFor)).toEqual(["personal", "other"]);
  });
});

describe("rewireCompBuildIds", () => {
  const comp = {
    buildIds: ["a", "b"],
    partyLines: [{ slots: ["a", null, "b"] }, { slots: ["b"] }],
    buildColors: { a: "red", b: "blue" },
    categories: [{ name: "x", buildIds: ["a", "b"] }],
  };
  test("replaces ids everywhere and does not mutate", () => {
    const snap = JSON.parse(JSON.stringify(comp));
    const out = rewireCompBuildIds(comp, { a: "z" });
    expect(out.buildIds).toEqual(["z", "b"]);
    expect(out.partyLines[0].slots).toEqual(["z", null, "b"]);
    expect(out.partyLines[1].slots).toEqual(["b"]);
    expect(out.buildColors).toEqual({ z: "red", b: "blue" });
    expect(out.categories[0].buildIds).toEqual(["z", "b"]);
    expect(comp).toEqual(snap);
  });
});

describe("copyForTeam", () => {
  test("new id, same title, comp folder, published fields cleared", () => {
    const out = copyForTeam({ id: "a", title: "T", publishedSlug: "s", publishedHash: "h", publishedAt: "x", foo: 1 }, "A/comps", "new-id");
    expect(out.id).toBe("new-id");
    expect(out.title).toBe("T");
    expect(out.folderId).toBe("A/comps");
    expect(out.foo).toBe(1);
    expect(Object.keys(out).some((k) => k.startsWith("published"))).toBe(false);
  });
});

describe("copyOutsideBuildsIntoTeam", () => {
  const mk = () => ({
    comp: { id: "c", folderId: "A/comps", buildIds: ["x", "y", "x"], partyLines: [{ slots: ["x", "y"] }], buildColors: {}, categories: [] },
    builds: [{ id: "x", title: "X", folderId: "p/b" }, { id: "y", title: "Y", folderId: "B/b" }],
  });
  const run = (over = {}) => {
    const { comp, builds } = mk();
    const saved = []; const comps = []; let n = 0;
    const args = { comp, builds, folders: [], teamRootFor, saveBuild: async (b) => { saved.push(b); }, saveComp: async (c) => { comps.push(c); }, newId: () => `n${++n}`, ...over };
    return { saved, comps, p: require("../../src/main/compTeamBuilds").copyOutsideBuildsIntoTeam(args) };
  };
  test("rewires the comp, copies each build once", async () => {
    const { saved, comps, p } = run();
    expect(await p).toEqual({ copied: 2 });
    expect(saved.map((b) => b.title)).toEqual(["X", "Y"]);
    expect(comps).toHaveLength(1);
    expect(comps[0].buildIds).toEqual(["n1", "n2", "n1"]);
    expect(comps[0].partyLines[0].slots).toEqual(["n1", "n2"]);
  });
  test("a failing save still rewires to earlier copies, then rejects", async () => {
    let k = 0;
    const { comps, p } = run({ saveBuild: async () => { if (++k === 2) throw new Error("boom"); } });
    await expect(p).rejects.toThrow("boom");
    expect(comps).toHaveLength(1);
    expect(comps[0].buildIds).toEqual(["n1", "y", "n1"]);
  });
  test("a personal comp is refused", async () => {
    const { comp, builds } = mk();
    const { saved, p } = run({ comp: { ...comp, folderId: "p/comps" }, builds });
    await expect(p).rejects.toThrow(/not in a team/);
    expect(saved).toHaveLength(0);
  });
  test("outsideBuildIds is empty for a personal comp", () => {
    const { comp, builds } = mk();
    expect(outsideBuildIds({ ...comp, folderId: "p/c" }, builds, [], teamRootFor)).toEqual([]);
  });
});

describe("activeConflictMessage", () => {
  const live = [{ id: "l1", title: "Quickness herald" }];
  const trashed = [{ id: "t1", title: "Old healer" }, { id: "t2", title: "Old dps" }];
  test("a trashed build is named; a build gone for good is counted", () => {
    expect(activeConflictMessage(["t1"], live, trashed))
      .toBe("1 build in this comp was deleted: \u201cOld healer\u201d. Remove it from the comp, then make it active.");
    expect(activeConflictMessage(["x"], live, trashed))
      .toBe("1 build in this comp was deleted. Remove it from the comp, then make it active.");
    expect(activeConflictMessage(["t1", "t2", "x"], live, trashed))
      .toBe("3 builds in this comp were deleted: \u201cOld healer\u201d, \u201cOld dps\u201d and 1 more. Remove them from the comp, then make it active.");
  });
  test("a build still in the library hasn't reached the team", () => {
    expect(activeConflictMessage(["l1", "t1"], live, trashed)).toBe(
      "1 build in this comp was deleted: \u201cOld healer\u201d. Remove it from the comp, then make it active. " +
      "1 build in this comp isn't in the team yet: \u201cQuickness herald\u201d. Copy it into the team, or try again in a moment."
    );
  });
});
