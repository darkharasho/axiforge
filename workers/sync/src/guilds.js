"use strict";
// Links between a team and GW2 guilds. Not items: no seq, no /changes.
// The GW2 key is used once to read the account's guild list and is never stored.
const { nowIso, json, errorResponse } = require("./db");
const { readJson } = require("./auth");
const { checkRateLimit } = require("./ratelimit");
const { requireMembership } = require("./teams");
const { normalizeGuildId, fetchAccountGuilds, fetchGuildInfo, Gw2Error } = require("./gw2");

const LINK_LIMIT_PER_MIN = 10;

const notMember = () => errorResponse("not_found", "No such team.");

function wire(r) {
  return {
    guildId: r.guild_id,
    name: r.guild_name,
    tag: r.guild_tag,
    linkedBy: { id: r.linked_by, login: r.login },
    linkedAt: r.linked_at,
  };
}

const SELECT = `SELECT g.*, (SELECT login FROM identities i WHERE i.user_id = g.linked_by ORDER BY i.provider = 'github' DESC LIMIT 1) AS login
                  FROM team_guilds g`;

// GET /teams/:teamId/guilds
async function listGuilds(_request, env, _deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  const { results } = await env.SYNC_DB.prepare(`${SELECT} WHERE g.team_id = ? ORDER BY g.linked_at, g.rowid`).bind(params.teamId).all();
  return json(results.map(wire));
}

// POST /teams/:teamId/guilds { guildId, gw2Token }
async function linkGuild(request, env, deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  const rl = await checkRateLimit(env.SYNC_RL, `guildlink:${auth.user.id}`, LINK_LIMIT_PER_MIN, 60, deps);
  if (!rl.ok) return errorResponse("rate_limited", "Too many link attempts. Try again shortly.", 429, { "Retry-After": String(rl.retryAfterSeconds) });
  const body = (await readJson(request)) || {};
  const guildId = normalizeGuildId(body.guildId);
  if (!guildId) return errorResponse("invalid", "That isn't a guild id.");
  const token = typeof body.gw2Token === "string" ? body.gw2Token.trim() : "";
  if (!token) return errorResponse("invalid", "Add a GW2 API key.");

  let name;
  let tag;
  try {
    const mine = await fetchAccountGuilds(token, deps);
    if (!mine.includes(guildId)) return errorResponse("forbidden", "Your GW2 account isn't in that guild.");
    const existing = await env.SYNC_DB.prepare(`${SELECT} WHERE g.team_id = ? AND g.guild_id = ?`).bind(params.teamId, guildId).first();
    if (existing) return json(wire(existing));
    ({ name, tag } = await fetchGuildInfo(guildId, deps));
  } catch (err) {
    if (err instanceof Gw2Error) {
      if (err.code === "invalid_token") return errorResponse("invalid", "That GW2 API key was refused.");
      return errorResponse("unavailable", "The Guild Wars 2 API isn't answering. Try again shortly.");
    }
    throw err;
  }
  await env.SYNC_DB.prepare(
    "INSERT OR IGNORE INTO team_guilds (team_id, guild_id, guild_name, guild_tag, linked_by, linked_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(params.teamId, guildId, name, tag, auth.user.id, nowIso(deps)).run();
  const row = await env.SYNC_DB.prepare(`${SELECT} WHERE g.team_id = ? AND g.guild_id = ?`).bind(params.teamId, guildId).first();
  return json(wire(row), 201);
}

// DELETE /teams/:teamId/guilds/:guildId
async function unlinkGuild(_request, env, _deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  const guildId = normalizeGuildId(decodeURIComponent(params.guildId || ""));
  const res = guildId
    ? await env.SYNC_DB.prepare("DELETE FROM team_guilds WHERE team_id = ? AND guild_id = ?").bind(params.teamId, guildId).run()
    : null;
  const changes = res && (res.meta ? res.meta.changes : res.changes);
  if (!changes) return errorResponse("not_found", "That guild isn't linked.");
  return new Response(null, { status: 204 });
}

module.exports = { listGuilds, linkGuild, unlinkGuild };
