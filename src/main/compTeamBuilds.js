"use strict";

/** Ids in comp.buildIds whose build is not in the comp's team (personal counts as outside). */
function outsideBuildIds(comp, builds, folders, teamRootFor) {
  const compRoot = teamRootFor(comp.folderId, folders);
  const byId = new Map((builds || []).map((b) => [b.id, b]));
  if (!compRoot) return [];
  const out = [];
  for (const id of new Set(comp.buildIds || [])) {
    const build = byId.get(id);
    if (!build) continue;
    const root = teamRootFor(build.folderId, folders);
    if (!root || root.teamId !== compRoot.teamId) out.push(id);
  }
  return out;
}

/** New comp with ids replaced in buildIds, party slots, buildColors keys and categories. */
function rewireCompBuildIds(comp, idMap) {
  const m = (id) => (Object.prototype.hasOwnProperty.call(idMap, id) ? idMap[id] : id);
  const next = { ...comp };
  if (Array.isArray(comp.buildIds)) next.buildIds = comp.buildIds.map(m);
  if (Array.isArray(comp.partyLines)) {
    next.partyLines = comp.partyLines.map((line) => (
      Array.isArray(line?.slots) ? { ...line, slots: line.slots.map((s) => (s == null ? s : m(s))) } : line
    ));
  }
  if (comp.buildColors && typeof comp.buildColors === "object") {
    next.buildColors = Object.fromEntries(Object.entries(comp.buildColors).map(([k, v]) => [m(k), v]));
  }
  if (Array.isArray(comp.categories)) {
    next.categories = comp.categories.map((c) => (
      Array.isArray(c?.buildIds) ? { ...c, buildIds: c.buildIds.map(m) } : c
    ));
  }
  return next;
}

/** A copy of a build for the comp's team: new id, published receipt dropped. */
function copyForTeam(build, folderId, newId) {
  const copy = { ...build, id: newId, folderId };
  for (const k of Object.keys(copy)) if (k.startsWith("published")) delete copy[k];
  return copy;
}

/**
 * Copy every outside build into the comp's team and rewire the comp. If a save
 * fails, the comp is still rewired to the copies made so far, then the error
 * is rethrown, so a retry does not copy those builds again.
 */
async function copyOutsideBuildsIntoTeam({ comp, builds, folders, teamRootFor, saveBuild, saveComp, newId }) {
  if (!teamRootFor(comp.folderId, folders)) throw new Error("This comp is not in a team, so there is nothing to copy builds into.");
  const ids = outsideBuildIds(comp, builds, folders, teamRootFor);
  const idMap = {};
  try {
    for (const id of ids) {
      const copy = copyForTeam(builds.find((b) => b.id === id), comp.folderId, newId());
      await saveBuild(copy);
      idMap[id] = copy.id;
    }
  } finally {
    if (Object.keys(idMap).length) await saveComp(rewireCompBuildIds(comp, idMap));
  }
  return { copied: ids.length };
}

module.exports = { outsideBuildIds, rewireCompBuildIds, copyForTeam, copyOutsideBuildsIntoTeam };
