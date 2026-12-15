"use strict";

/** Ids in comp.buildIds whose build is not in the comp's team (personal counts as outside). */
function outsideBuildIds(comp, builds, folders, teamRootFor) {
  const compRoot = teamRootFor(comp.folderId, folders);
  const byId = new Map((builds || []).map((b) => [b.id, b]));
  const out = [];
  for (const id of comp.buildIds || []) {
    const build = byId.get(id);
    if (!build) continue;
    const root = teamRootFor(build.folderId, folders);
    if (!root || !compRoot || root.teamId !== compRoot.teamId) out.push(id);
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

module.exports = { outsideBuildIds, rewireCompBuildIds, copyForTeam };
