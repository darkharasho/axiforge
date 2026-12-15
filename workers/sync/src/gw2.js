"use strict";
// Guild Wars 2 API helper. Tokens are only ever sent in the Authorization
// header to api.guildwars2.com; they are never stored or logged here.

const API = "https://api.guildwars2.com/v2";
const GUILD_ID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;

class Gw2Error extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = "Gw2Error";
    this.code = code;
  }
}

function normalizeGuildId(raw) {
  if (typeof raw !== "string") return null;
  const id = raw.trim().toUpperCase();
  return GUILD_ID_RE.test(id) ? id : null;
}

async function gw2Get(path, headers, deps) {
  const fetchImpl = deps.fetchImpl || fetch;
  let res;
  try {
    res = await fetchImpl(API + path, { headers });
  } catch {
    throw new Gw2Error("unavailable", "The Guild Wars 2 API is unavailable.");
  }
  if (res.status === 401 || res.status === 403) throw new Gw2Error("invalid_token", "The API key was refused.");
  if (!res.ok) throw new Gw2Error("unavailable", "The Guild Wars 2 API is unavailable.");
  try {
    return await res.json();
  } catch {
    throw new Gw2Error("unavailable", "The Guild Wars 2 API sent an unreadable answer.");
  }
}

async function fetchAccountGuilds(token, deps = {}) {
  const body = await gw2Get("/account", { Authorization: "Bearer " + token }, deps);
  const guilds = Array.isArray(body && body.guilds) ? body.guilds : [];
  return guilds.map(normalizeGuildId).filter(Boolean);
}

async function fetchGuildInfo(guildId, deps = {}) {
  const body = await gw2Get("/guild/" + encodeURIComponent(guildId), {}, deps);
  if (!body || typeof body.name !== "string") throw new Gw2Error("unavailable", "The Guild Wars 2 API sent an unreadable answer.");
  return { name: body.name, tag: typeof body.tag === "string" ? body.tag : null };
}

module.exports = { normalizeGuildId, fetchAccountGuilds, fetchGuildInfo, Gw2Error };
