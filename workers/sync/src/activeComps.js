"use strict";
// Which team comps are active. Not items: no seq, no /changes.
const { nowIso, json, errorResponse } = require("./db");
const { requireMembership } = require("./teams");
const { loadTeamAccess } = require("./access");

const notMember = () => errorResponse("not_found", "No such team.");

async function liveComp(env, teamId, compId) {
  return env.SYNC_DB.prepare("SELECT id, type, parent_id, body FROM items WHERE team_id = ? AND id = ? AND type = 'comp' AND deleted = 0").bind(teamId, compId).first();
}

function compBuildIds(comp) {
  try {
    const ids = JSON.parse(comp.body).buildIds;
    return Array.isArray(ids) ? ids.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// Build ids of `comp` that aren't live builds of the team, in the comp's order.
async function outsideBuildIds(env, teamId, comp) {
  const ids = [...new Set(compBuildIds(comp))];
  if (!ids.length) return [];
  const live = new Set();
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const { results } = await env.SYNC_DB.prepare(
      `SELECT id FROM items WHERE team_id = ? AND type = 'build' AND deleted = 0 AND id IN (${chunk.map(() => "?").join(",")})`
    ).bind(teamId, ...chunk).all();
    for (const row of results) live.add(row.id);
  }
  return ids.filter((id) => !live.has(id));
}

// GET /teams/:teamId/active
async function listActive(_request, env, _deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  const { results } = await env.SYNC_DB.prepare(
    `SELECT a.comp_id FROM active_comps a
       JOIN items i ON i.team_id = a.team_id AND i.id = a.comp_id AND i.type = 'comp' AND i.deleted = 0
      WHERE a.team_id = ? ORDER BY a.set_at, a.rowid`
  ).bind(params.teamId).all();
  return json({ compIds: results.map((r) => r.comp_id) });
}

// PUT /teams/:teamId/active/:compId
async function setActive(_request, env, deps, auth, params) {
  const m = await requireMembership(env, params.teamId, auth.user.id);
  if (!m) return notMember();
  const compId = params.compId || "";
  const comp = await liveComp(env, params.teamId, compId);
  if (!comp) return errorResponse("not_found", "No such comp.");
  const access = await loadTeamAccess(env, params.teamId, auth.user.id, m.role);
  // A comp the caller can't read looks the same as a missing one.
  if (!access.unrestricted && !access.canRead(comp)) return errorResponse("not_found", "No such comp.");
  const outside = await outsideBuildIds(env, params.teamId, comp);
  if (outside.length) return json({ error: { code: "conflict", message: "Some builds aren't in this team.", buildIds: outside } }, 409);
  if (!access.unrestricted) {
    const ids = [...new Set(compBuildIds(comp))];
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      const { results } = await env.SYNC_DB.prepare(
        `SELECT id, type, parent_id FROM items WHERE team_id = ? AND type = 'build' AND deleted = 0 AND id IN (${chunk.map(() => "?").join(",")})`
      ).bind(params.teamId, ...chunk).all();
      if (results.some((row) => !access.canRead(row))) return errorResponse("forbidden", "You can't see every build in this comp.");
    }
  }
  await env.SYNC_DB.prepare(
    "INSERT INTO active_comps (team_id, comp_id, set_by, set_at) VALUES (?, ?, ?, ?) ON CONFLICT (team_id, comp_id) DO UPDATE SET set_by = excluded.set_by, set_at = excluded.set_at"
  ).bind(params.teamId, compId, auth.user.id, nowIso(deps)).run();
  return new Response(null, { status: 204 });
}

// DELETE /teams/:teamId/active/:compId
async function clearActive(_request, env, _deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  await env.SYNC_DB.prepare("DELETE FROM active_comps WHERE team_id = ? AND comp_id = ?").bind(params.teamId, params.compId || "").run();
  return new Response(null, { status: 204 });
}

module.exports = { listActive, setActive, clearActive, outsideBuildIds };
