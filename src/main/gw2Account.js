"use strict";
// GW2 API lookups for the guild-comps link flow. The player's key stays on this
// machine and nothing GW2-related goes to our Worker but guild ids, names and
// tags: the GW2 API refuses Cloudflare's addresses, so the Worker can't ask it.

const BASE = "https://api.guildwars2.com";

function get(path, key, fetchImpl, query) {
  const url = new URL(BASE + path);
  if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  return (fetchImpl || ((...a) => fetch(...a)))(url.toString(), {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
  });
}

async function checkKey(key, fetchImpl) {
  try {
    const info = await get("/v2/tokeninfo", key, fetchImpl);
    if (info.status === 400 || info.status === 401 || info.status === 403) return { ok: false, reason: "refused" };
    if (!info.ok) return { ok: false, reason: "unavailable" };
    const perms = ((await info.json()) || {}).permissions;
    if (!Array.isArray(perms) || !perms.includes("account")) return { ok: false, reason: "no_account_permission" };
    const acct = await get("/v2/account", key, fetchImpl);
    if (acct.status === 400 || acct.status === 401 || acct.status === 403) return { ok: false, reason: "refused" };
    if (!acct.ok) return { ok: false, reason: "unavailable" };
    const name = ((await acct.json()) || {}).name;
    return { ok: true, accountName: String(name || "") };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

// Your account's guilds with name and tag, looked up side by side. A guild the
// API won't describe is left out.
async function listMyGuilds(key, fetchImpl) {
  const acct = await get("/v2/account", key, fetchImpl);
  if (!acct.ok) throw new Error("The Guild Wars 2 API isn't answering. Try again shortly.");
  const ids = ((await acct.json()) || {}).guilds || [];
  const found = await Promise.all(ids.map(async (id) => {
    try {
      const r = await get(`/v2/guild/${encodeURIComponent(id)}`, key, fetchImpl);
      if (!r.ok) return null;
      const g = await r.json();
      return { id: g.id || id, name: g.name, tag: g.tag };
    } catch {
      return null;
    }
  }));
  return found.filter(Boolean);
}

module.exports = { checkKey, listMyGuilds };
