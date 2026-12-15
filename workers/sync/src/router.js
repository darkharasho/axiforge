"use strict";
// Routes /api/sync/*. Every handler has the signature
//   (request, env, deps, auth, params) → Response
// `deps` = { fetchImpl, now } for tests; `auth` = { user, sessionHash }.
const { json, errorResponse } = require("./db");
const auth = require("./auth");
const teams = require("./teams");
const items = require("./items");
const guilds = require("./guilds");
const activeComps = require("./activeComps");
const guildComps = require("./guildComps");

const PREFIX = "/api/sync";

// [method, pattern, handler, requiresAuth]
const ROUTES = [
  ["POST",   /^\/auth\/github$/,                                 auth.handleGithubLogin, false],
  ["DELETE", /^\/auth\/session$/,                                auth.handleLogout,      true],
  ["POST",   /^\/teams$/,                                        teams.createTeam,       true],
  ["POST",   /^\/teams\/join$/,                                  teams.joinTeam,         true],
  ["GET",    /^\/teams$/,                                        teams.listTeams,        true],
  ["PATCH",  /^\/teams\/(?<teamId>[^/]+)$/,                      teams.renameTeam,       true],
  ["DELETE", /^\/teams\/(?<teamId>[^/]+)$/,                      teams.deleteTeam,       true],
  ["GET",    /^\/teams\/(?<teamId>[^/]+)\/members$/,             teams.listMembers,      true],
  ["DELETE", /^\/teams\/(?<teamId>[^/]+)\/members\/(?<userId>[^/]+)$/, teams.removeMember, true],
  ["PATCH",  /^\/teams\/(?<teamId>[^/]+)\/members\/(?<userId>[^/]+)$/, teams.setMemberRole, true],
  ["POST",   /^\/teams\/(?<teamId>[^/]+)\/invite\/rotate$/,      teams.rotateInvite,     true],
  ["GET",    /^\/teams\/(?<teamId>[^/]+)\/grants$/,              teams.listGrants,       true],
  ["PUT",    /^\/teams\/(?<teamId>[^/]+)\/grants\/(?<folderId>[^/]+)\/(?<userId>[^/]+)$/, teams.setGrant,   true],
  ["DELETE", /^\/teams\/(?<teamId>[^/]+)\/grants\/(?<folderId>[^/]+)\/(?<userId>[^/]+)$/, teams.clearGrant, true],
  ["GET",    /^\/teams\/(?<teamId>[^/]+)\/guilds$/,              guilds.listGuilds,      true],
  ["POST",   /^\/teams\/(?<teamId>[^/]+)\/guilds$/,              guilds.linkGuild,       true],
  ["DELETE", /^\/teams\/(?<teamId>[^/]+)\/guilds\/(?<guildId>[^/]+)$/, guilds.unlinkGuild, true],
  ["GET",    /^\/teams\/(?<teamId>[^/]+)\/active$/,              activeComps.listActive, true],
  ["PUT",    /^\/teams\/(?<teamId>[^/]+)\/active\/(?<compId>[^/]+)$/, activeComps.setActive,  true],
  ["DELETE", /^\/teams\/(?<teamId>[^/]+)\/active\/(?<compId>[^/]+)$/, activeComps.clearActive, true],
  ["GET",    /^\/guild-comps$/,                                  guildComps.getGuildComps, false],
  ["GET",    /^\/teams\/(?<teamId>[^/]+)\/changes$/,             items.getChanges,       true],
  ["PUT",    /^\/teams\/(?<teamId>[^/]+)\/items\/(?<itemId>[^/:]+)$/, items.putItem,      true],
  ["DELETE", /^\/teams\/(?<teamId>[^/]+)\/items\/(?<itemId>[^/:]+)$/, items.deleteItem,   true],
  ["POST",   /^\/teams\/(?<teamId>[^/]+)\/items:bulk$/,          items.bulkItems,        true],
  ["POST",   /^\/teams\/(?<teamId>[^/]+)\/items:verify$/,        items.verifyItems,      true],
  ["GET",    /^\/teams\/(?<teamId>[^/]+)\/trash$/,               items.listTrash,        true],
  ["POST",   /^\/teams\/(?<teamId>[^/]+)\/trash\/(?<itemId>[^/]+)\/restore$/, items.restoreItem, true],
];

async function handleSync(request, env, deps = {}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(PREFIX + "/")) return null;
  const path = url.pathname.slice(PREFIX.length);
  const method = request.method.toUpperCase();

  if (path === "/guild-comps" && method === "OPTIONS") return guildComps.preflight();

  try {
    let pathMatched = false;
    for (const [m, pattern, handler, requiresAuth] of ROUTES) {
      const match = path.match(pattern);
      if (!match) continue;
      pathMatched = true;
      if (m !== method) continue;
      let params;
      try {
        params = Object.fromEntries(Object.entries(match.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]));
      } catch {
        return errorResponse("invalid", "Malformed URL.");
      }
      let session = null;
      if (requiresAuth) {
        session = await auth.authenticate(request, env, deps);
        if (!session) return errorResponse("unauthorized", "Sign in to sync teams.");
      }
      return await handler(request, env, deps, session, params);
    }
    if (pathMatched) return errorResponse("invalid", "Method not allowed.", 405);
    return errorResponse("not_found", "No such route.");
  } catch (err) {
    console.error("[sync] unhandled:", err && err.stack || err);
    return json({ error: { code: "internal", message: "Internal error." } }, 500);
  }
}

module.exports = { handleSync, ROUTES };
