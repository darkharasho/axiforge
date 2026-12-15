"use strict";
// Links between a team and GW2 guilds. Not items: no seq, no /changes.
// The app reads the guild's id, name and tag from the GW2 API on the player's own
// machine and sends them: the GW2 API refuses Cloudflare's shared addresses (429),
// so the server can't check membership itself. Linking needs team membership.
const { nowIso, json, errorResponse } = require("./db");
const { readJson } = require("./auth");
const { checkRateLimit } = require("./ratelimit");
const { requireMembership } = require("./teams");
const { normalizeGuildId } = require("./gw2");

const LINK_LIMIT_PER_MIN = 10;
const NAME_MAX = 64;
const TAG_MAX = 8;

// A trimmed string up to max chars with no control characters, or null.
function text(v, max) {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return t && t.length <= max ? t : null;
}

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

// POST /teams/:teamId/guilds { guildId, name, tag }
async function linkGuild(request, env, deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  const rl = await checkRateLimit(env.SYNC_RL, `guildlink:${auth.user.id}`, LINK_LIMIT_PER_MIN, 60, deps);
  if (!rl.ok) return errorResponse("rate_limited", "Too many link attempts. Try again shortly.", 429, { "Retry-After": String(rl.retryAfterSeconds) });
  const body = (await readJson(request)) || {};
  const guildId = normalizeGuildId(body.guildId);
  if (!guildId) return errorResponse("invalid", "That isn't a guild id.");
  const name = text(body.name, NAME_MAX);
  if (!name) return errorResponse("invalid", "The guild needs a name.");
  const tag = body.tag == null || body.tag === "" ? null : text(body.tag, TAG_MAX);
  if (body.tag != null && body.tag !== "" && !tag) return errorResponse("invalid", "That isn't a guild tag.");

  const existing = await env.SYNC_DB.prepare(`${SELECT} WHERE g.team_id = ? AND g.guild_id = ?`).bind(params.teamId, guildId).first();
  if (existing) return json(wire(existing));
  await env.SYNC_DB.prepare(
    "INSERT OR IGNORE INTO team_guilds (team_id, guild_id, guild_name, guild_tag, linked_by, linked_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(params.teamId, guildId, name, tag, auth.user.id, nowIso(deps)).run();
  const row = await env.SYNC_DB.prepare(`${SELECT} WHERE g.team_id = ? AND g.guild_id = ?`).bind(params.teamId, guildId).first();
  return json(wire(row), 201);
}

// DELETE /teams/:teamId/guilds/:guildId
async function unlinkGuild(_request, env, _deps, auth, params) {
  if (!(await requireMembership(env, params.teamId, auth.user.id))) return notMember();
  const guildId = normalizeGuildId(params.guildId || "");
  const res = guildId
    ? await env.SYNC_DB.prepare("DELETE FROM team_guilds WHERE team_id = ? AND guild_id = ?").bind(params.teamId, guildId).run()
    : null;
  const changes = res && (res.meta ? res.meta.changes : res.changes);
  if (!changes) return errorResponse("not_found", "That guild isn't linked.");
  return new Response(null, { status: 204 });
}

module.exports = { listGuilds, linkGuild, unlinkGuild };
