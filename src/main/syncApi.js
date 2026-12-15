"use strict";
// Thin client for the team-sync Worker (workers/sync). Every failure is a
// SyncApiError with a stable `code` so the engine can branch without parsing
// messages. Network errors and 5xx are both SYNC_OFFLINE: "retry later".

const DEFAULT_BASE_URL = "https://build.axi.link/api/sync";

const CODE_BY_STATUS = {
  400: "SYNC_INVALID",
  401: "SYNC_UNAUTHORIZED",
  403: "SYNC_FORBIDDEN",
  404: "SYNC_NOT_FOUND",
  409: "SYNC_CONFLICT",
  413: "SYNC_TOO_LARGE",
  429: "SYNC_RATE_LIMITED",
};

class SyncApiError extends Error {
  constructor(code, message, { status = 0, current = null, retryAfterMs = null, buildIds = null } = {}) {
    super(message);
    this.name = "SyncApiError";
    this.code = code;
    this.status = status;
    this.current = current;
    this.retryAfterMs = retryAfterMs;
    this.buildIds = buildIds;
  }
}

class SyncApi {
  constructor({ baseUrl, getToken, fetchImpl, userAgent } = {}) {
    this.baseUrl = (baseUrl || process.env.AXIFORGE_SYNC_BASE || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.getToken = getToken || (async () => null);
    this.fetchImpl = fetchImpl || ((...a) => fetch(...a));
    this.userAgent = userAgent || "AxiForge";
  }

  async #request(method, path, { body, auth = true, query } = {}) {
    const url = new URL(this.baseUrl + path);
    if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    const headers = { Accept: "application/json", "User-Agent": this.userAgent };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (auth) {
      const token = await this.getToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
    let res;
    try {
      res = await this.fetchImpl(url.toString(), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (err) {
      throw new SyncApiError("SYNC_OFFLINE", `Network error: ${err.message}`, { status: 0 });
    }
    const text = await res.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { data = null; } }
    if (res.ok) return data;
    const code = CODE_BY_STATUS[res.status] || "SYNC_OFFLINE";
    const message = (data && data.error && data.error.message) || `Sync server error ${res.status}`;
    const retryAfter = res.headers && res.headers.get ? res.headers.get("retry-after") : null;
    throw new SyncApiError(code, message, {
      status: res.status,
      current: data && data.current ? data.current : null,
      retryAfterMs: retryAfter ? Number(retryAfter) * 1000 : null,
      buildIds: data && data.error && Array.isArray(data.error.buildIds) ? data.error.buildIds : null,
    });
  }

  loginGithub(githubToken) { return this.#request("POST", "/auth/github", { body: { token: githubToken }, auth: false }); }
  logout() { return this.#request("DELETE", "/auth/session"); }

  // `opts.id` asks the server to use a client-chosen team id (migration reuses
  // the legacy shared folder's id so teammates re-link in place). The server
  // may ignore it or answer 409 if it is taken.
  createTeam(name, opts = {}) { return this.#request("POST", "/teams", { body: { name, ...(opts && opts.id ? { id: opts.id } : {}) } }); }
  joinTeam(inviteCode) { return this.#request("POST", "/teams/join", { body: { inviteCode } }); }
  listTeams() { return this.#request("GET", "/teams"); }
  listMembers(teamId) { return this.#request("GET", `/teams/${encodeURIComponent(teamId)}/members`); }
  removeMember(teamId, userId) { return this.#request("DELETE", `/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`); }
  rotateInvite(teamId) { return this.#request("POST", `/teams/${encodeURIComponent(teamId)}/invite/rotate`); }
  // PATCH /teams/:id is a patch — only the keys present are written. Both of
  // these go through it, so a rename never disturbs the publish target and vice
  // versa.
  updateTeam(teamId, patch) { return this.#request("PATCH", `/teams/${encodeURIComponent(teamId)}`, { body: patch }); }
  renameTeam(teamId, name) { return this.updateTeam(teamId, { name }); }
  // It can be changed, not cleared: the server refuses null.
  setTeamPublishOwner(teamId, publishOwner, publishOwnerType) {
    return this.updateTeam(teamId, { publishOwner, publishOwnerType });
  }
  deleteTeam(teamId) { return this.#request("DELETE", `/teams/${encodeURIComponent(teamId)}`); }

  // Per-folder access. A member is served only their own rows; an owner gets the
  // whole team's, which is what the access editor lists.
  listGrants(teamId) { return this.#request("GET", `/teams/${encodeURIComponent(teamId)}/grants`); }
  setGrant(teamId, folderId, userId, access) {
    return this.#request("PUT", `/teams/${encodeURIComponent(teamId)}/grants/${encodeURIComponent(folderId)}/${encodeURIComponent(userId)}`, { body: { access } });
  }
  clearGrant(teamId, folderId, userId) {
    return this.#request("DELETE", `/teams/${encodeURIComponent(teamId)}/grants/${encodeURIComponent(folderId)}/${encodeURIComponent(userId)}`);
  }

  // Guild links and active comps. Neither is an item: no seq, no /changes.
  // The GW2 key never comes here: linking sends the guild's id, name and tag.
  listTeamGuilds(teamId) { return this.#request("GET", `/teams/${encodeURIComponent(teamId)}/guilds`); }
  linkTeamGuild(teamId, { guildId, name, tag }) {
    return this.#request("POST", `/teams/${encodeURIComponent(teamId)}/guilds`, { body: { guildId, name, tag } });
  }
  unlinkTeamGuild(teamId, guildId) {
    return this.#request("DELETE", `/teams/${encodeURIComponent(teamId)}/guilds/${encodeURIComponent(guildId)}`);
  }
  listActiveComps(teamId) { return this.#request("GET", `/teams/${encodeURIComponent(teamId)}/active`); }
  setCompActive(teamId, compId) {
    return this.#request("PUT", `/teams/${encodeURIComponent(teamId)}/active/${encodeURIComponent(compId)}`);
  }
  clearCompActive(teamId, compId) {
    return this.#request("DELETE", `/teams/${encodeURIComponent(teamId)}/active/${encodeURIComponent(compId)}`);
  }

  // `resyncing` says this request is part of a from-0 re-pull that has already
  // been told to resync, so the server must not tell it again — every page
  // boundary of that walk sits below `grants_seq` and would otherwise re-signal
  // forever. @see TeamSync#_pullTeamInner
  changes(teamId, since, limit = 200, { resyncing = false } = {}) {
    const query = { since, limit };
    if (resyncing) query.resyncing = 1;
    return this.#request("GET", `/teams/${encodeURIComponent(teamId)}/changes`, { query });
  }
  putItem(teamId, itemId, payload) { return this.#request("PUT", `/teams/${encodeURIComponent(teamId)}/items/${encodeURIComponent(itemId)}`, { body: payload }); }
  deleteItem(teamId, itemId, baseVersion) { return this.#request("DELETE", `/teams/${encodeURIComponent(teamId)}/items/${encodeURIComponent(itemId)}`, { query: { baseVersion } }); }
  bulk(teamId, items) { return this.#request("POST", `/teams/${encodeURIComponent(teamId)}/items:bulk`, { body: { items } }); }

  // "Is this really gone?" for ids a full walk of the change log did not
  // account for. Answers per id: live | deleted | hidden | missing. Nothing is
  // ever removed locally without one of these — an error here (or an older
  // server that has no such route) means the pull leaves the library alone.
  // @see TeamSync#_pruneUnseen
  verifyItems(teamId, ids) { return this.#request("POST", `/teams/${encodeURIComponent(teamId)}/items:verify`, { body: { ids } }); }

  // The shared team trash. Unlike every other read here this one is not part of
  // the sync loop — it is only fetched when somebody opens the trash — so it has
  // no cursor and no incremental form.
  listTrash(teamId) { return this.#request("GET", `/teams/${encodeURIComponent(teamId)}/trash`); }
  restoreItem(teamId, itemId) { return this.#request("POST", `/teams/${encodeURIComponent(teamId)}/trash/${encodeURIComponent(itemId)}/restore`); }
}

module.exports = { SyncApi, SyncApiError, DEFAULT_BASE_URL };
