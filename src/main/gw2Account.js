"use strict";
// GW2 API lookups for the guild-comps link flow. The player's key stays on this
// machine: only a short-lived `account` subtoken is ever sent to our Worker.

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

async function listMyGuilds(key, fetchImpl) {
  const acct = await get("/v2/account", key, fetchImpl);
  if (!acct.ok) throw new Error("GW2 account lookup failed.");
  const ids = ((await acct.json()) || {}).guilds || [];
  const out = [];
  for (const id of ids) {
    const r = await get(`/v2/guild/${encodeURIComponent(id)}`, key, fetchImpl);
    if (!r.ok) continue;
    const g = await r.json();
    out.push({ id: g.id || id, name: g.name, tag: g.tag });
  }
  return out;
}

const REFUSED = "That GW2 API key was refused.";
const UNAVAILABLE = "The Guild Wars 2 API isn't answering. Try again shortly.";

// Only a 400/401/403 means the key itself was refused; a GW2 outage (5xx, no
// answer, an unreadable one) says so instead of blaming the key.
async function subtoken(key, fetchImpl) {
  const expire = new Date(Date.now() + 5 * 60_000).toISOString();
  let r;
  try {
    r = await get("/v2/createsubtoken", key, fetchImpl, { permissions: "account", expire });
  } catch {
    throw new Error(UNAVAILABLE);
  }
  if (r.status === 400 || r.status === 401 || r.status === 403) throw new Error(REFUSED);
  if (!r.ok) throw new Error(UNAVAILABLE);
  let t;
  try {
    t = ((await r.json()) || {}).subtoken;
  } catch {
    throw new Error(UNAVAILABLE);
  }
  if (!t) throw new Error(UNAVAILABLE);
  return t;
}

module.exports = { checkKey, listMyGuilds, subtoken };
