"use strict";
const { outsideBuildIds, rewireCompBuildIds, copyForTeam } = require("../../src/main/compTeamBuilds");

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
