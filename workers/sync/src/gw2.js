"use strict";
// Guild Wars 2 ids. The Worker never calls the GW2 API: it answers Cloudflare's
// shared addresses with 429, so clients read it themselves and send the ids.

const GUILD_ID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;

function normalizeGuildId(raw) {
  if (typeof raw !== "string") return null;
  const id = raw.trim().toUpperCase();
  return GUILD_ID_RE.test(id) ? id : null;
}

module.exports = { normalizeGuildId };
