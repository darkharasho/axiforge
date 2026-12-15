"use strict";
// GET /guild-comps?guilds=<id>,<id>: the one public endpoint. The caller reads
// its own guild ids from the GW2 API and sends them (the GW2 API refuses
// Cloudflare's shared addresses, so the server can't ask it); teams linked to
// those guilds hand out their active comps and the builds in them. Membership
// isn't proven: anyone with a guild's id can read its active comps.
const { json, errorResponse } = require("./db");
const { checkRateLimit } = require("./ratelimit");
const { normalizeGuildId } = require("./gw2");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const IP_LIMIT_PER_MIN = 120;
// A GW2 account is in at most 5 guilds; a little room for that ever changing.
const MAX_GUILDS = 10;
const CHUNK = 50;

function withCors(res) {
  for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
  return res;
}

function preflight() {
  return new Response(null, { status: 204, headers: CORS });
}

function parse(text) {
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

const placeholders = (n) => Array.from({ length: n }, () => "?").join(",");

// A build as the AxiDPS plugin reads it (gearCheck.js, match.js, view.js and
// comps.js in axidps-guild-comps). An allow-list: a full build is ~14 KB, mostly
// trait and skill descriptions, icons and backgrounds the plugin never shows,
// and it has to fit several builds in a 14 KB offline cache. Library-only
// fields (folder, tags, trash/archive stamps, published receipts) stay home.
const BUILD_KEYS = ["id", "title", "name", "profession", "gameMode", "notes"];
const EQUIPMENT_KEYS = ["slots", "weapons", "runes", "sigils", "infusions", "relic", "food", "utility"];
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

// {id, name} of a trait or skill ref; null/empty stays as it was.
const ref = (r) => (isObj(r) ? pick(r, ["id", "name"]) : r);

function slimSpec(spec) {
  if (!isObj(spec)) return spec;
  const out = pick(spec, ["id", "name", "elite", "majorChoices"]);
  if (isObj(spec.majorTraitsByTier)) {
    out.majorTraitsByTier = {};
    for (const [tier, refs] of Object.entries(spec.majorTraitsByTier)) {
      out.majorTraitsByTier[tier] = Array.isArray(refs) ? refs.map(ref) : refs;
    }
  }
  return out;
}

function slimSkills(skills) {
  if (!isObj(skills)) return skills;
  const out = {};
  if (skills.heal !== undefined) out.heal = ref(skills.heal);
  if (skills.utility !== undefined) out.utility = Array.isArray(skills.utility) ? skills.utility.map(ref) : skills.utility;
  if (skills.elite !== undefined) out.elite = ref(skills.elite);
  return out;
}

function slimBuild(body) {
  if (!isObj(body)) return {};
  const out = pick(body, BUILD_KEYS);
  if (Array.isArray(body.specializations)) out.specializations = body.specializations.map(slimSpec);
  if (body.skills !== undefined) out.skills = slimSkills(body.skills);
  if (body.underwaterSkills !== undefined) out.underwaterSkills = slimSkills(body.underwaterSkills);
  if (isObj(body.equipment)) out.equipment = pick(body.equipment, EQUIPMENT_KEYS);
  return out;
}

// The ?guilds= list as normalized, de-duplicated guild ids, or null if any is bad.
function guildIdsFrom(request) {
  const raw = new URL(request.url).searchParams.get("guilds") || "";
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length > MAX_GUILDS) return null;
  const ids = parts.map(normalizeGuildId);
  if (ids.some((id) => !id)) return null;
  return [...new Set(ids)];
}

async function handle(request, env, deps) {
  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const rl = await checkRateLimit(env.SYNC_RL, `g2c:ip:${ip}`, IP_LIMIT_PER_MIN, 60, deps);
  if (!rl.ok) return errorResponse("rate_limited", "Too many requests. Try again shortly.", 429, { "Retry-After": String(rl.retryAfterSeconds) });

  const mine = guildIdsFrom(request);
  if (!mine) return errorResponse("invalid", "Send up to 10 guild ids, separated by commas.");
  if (!mine.length) return json({ guilds: [], teams: [] });

  // team_guilds (caller's guilds) -> active_comps -> live comp items
  const rows = [];
  for (let i = 0; i < mine.length; i += CHUNK) {
    const chunk = mine.slice(i, i + CHUNK);
    const { results } = await env.SYNC_DB.prepare(
      `SELECT g.team_id, g.guild_id, g.guild_name, g.guild_tag, t.name AS team_name,
              c.id AS comp_id, c.body AS comp_body, c.updated_at AS comp_updated_at, a.set_at
         FROM team_guilds g
         JOIN teams t ON t.id = g.team_id
         LEFT JOIN active_comps a ON a.team_id = g.team_id
         LEFT JOIN items c ON c.team_id = a.team_id AND c.id = a.comp_id AND c.type = 'comp' AND c.deleted = 0
        WHERE g.guild_id IN (${placeholders(chunk.length)})
        ORDER BY g.team_id, a.set_at, a.rowid`
    ).bind(...chunk).all();
    rows.push(...results);
  }

  const guilds = new Map();
  const teams = new Map();
  for (const r of rows) {
    if (!guilds.has(r.guild_id)) guilds.set(r.guild_id, { guildId: r.guild_id, name: r.guild_name, tag: r.guild_tag });
    let team = teams.get(r.team_id);
    if (!team) {
      team = { teamId: r.team_id, teamName: r.team_name, guildIds: [], comps: [], _seen: new Set() };
      teams.set(r.team_id, team);
    }
    if (!team.guildIds.includes(r.guild_id)) team.guildIds.push(r.guild_id);
    if (r.comp_id && r.comp_body !== null && !team._seen.has(r.comp_id)) {
      team._seen.add(r.comp_id);
      const b = parse(r.comp_body);
      team.comps.push({
        id: r.comp_id,
        name: b.name ?? "",
        gameMode: b.gameMode ?? null,
        notes: b.notes ?? "",
        partyLines: b.partyLines ?? [],
        categories: b.categories ?? [],
        buildIds: Array.isArray(b.buildIds) ? b.buildIds : [],
        buildColors: b.buildColors ?? {},
        updatedAt: r.comp_updated_at,
        builds: {},
      });
    }
  }

  // one IN query per team for its builds, only from that team
  for (const team of teams.values()) {
    const ids = [...new Set(team.comps.flatMap((c) => c.buildIds.filter((x) => typeof x === "string")))];
    const found = new Map();
    for (let i = 0; i < ids.length; i += CHUNK) {
      const chunk = ids.slice(i, i + CHUNK);
      const { results } = await env.SYNC_DB.prepare(
        `SELECT id, body FROM items WHERE team_id = ? AND type = 'build' AND deleted = 0 AND body IS NOT NULL AND id IN (${placeholders(chunk.length)})`
      ).bind(team.teamId, ...chunk).all();
      for (const row of results) found.set(row.id, slimBuild(parse(row.body)));
    }
    for (const comp of team.comps) {
      for (const id of comp.buildIds) if (found.has(id)) comp.builds[id] = found.get(id);
    }
    delete team._seen;
  }

  const teamList = [...teams.values()].filter((t) => t.comps.length);
  return json({ guilds: [...guilds.values()], teams: teamList });
}

async function getGuildComps(request, env, deps = {}) {
  try {
    return withCors(await handle(request, env, deps));
  } catch (err) {
    console.error("[sync] guild-comps:", err && err.message || err);
    return withCors(json({ error: { code: "internal", message: "Internal error." } }, 500));
  }
}

module.exports = { getGuildComps, preflight, withCors, slimBuild };
