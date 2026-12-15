// Which team comps are active — the ones a team's linked guilds see in AxiDPS.
//
// Active state is not an item: it never rides the outbox or a pull, so the
// renderer asks the server for it. This module keeps the last answer per team
// so the comp list and detail can draw synchronously. Refresh it after the team
// list loads (teams.js loadTeamState), when the comps page opens, and after a
// local toggle (done here).

import { showConfirmModal } from "../confirm-modal.js";
import { escapeHtml } from "../utils.js";

// teamId -> Set of active comp ids.
const _active = new Map();
const _listeners = new Set();
// Bumped by every refresh and every local change: a refresh whose answer
// arrives after a newer one started, or after a toggle, is dropped rather than
// painting the older state over the newer.
let _gen = 0;

function _api() {
  return (typeof window !== "undefined" && window.desktopApi) || {};
}

function _emit() {
  for (const cb of _listeners) {
    try { cb(); } catch { /* one listener's failure must not stop the others */ }
  }
}

/**
 * Re-read active comps for these teams. Teams not in the list are forgotten; a
 * team whose read fails keeps what was known, so a network blip doesn't make
 * every Active badge vanish.
 */
export async function refreshActive(teamIds) {
  const ids = [...new Set((teamIds || []).filter(Boolean))];
  const gen = ++_gen;
  const api = _api();
  const results = await Promise.all(ids.map(async (teamId) => {
    try {
      const out = await api.listActiveComps(teamId);
      return [teamId, new Set(Array.isArray(out?.compIds) ? out.compIds : [])];
    } catch {
      return [teamId, null];
    }
  }));
  if (gen !== _gen) return;
  for (const teamId of [..._active.keys()]) if (!ids.includes(teamId)) _active.delete(teamId);
  for (const [teamId, set] of results) if (set) _active.set(teamId, set);
  _emit();
}

export function isActive(teamId, compId) {
  return !!(teamId && compId && _active.get(teamId)?.has(compId));
}

/** Call `cb` whenever the active set may have changed. Returns an unsubscribe. */
export function onActiveChange(cb) {
  _listeners.add(cb);
  return () => _listeners.delete(cb);
}

function _set(teamId, compId, on) {
  _gen++;
  const set = _active.get(teamId) || new Set();
  if (on) set.add(compId);
  else set.delete(compId);
  _active.set(teamId, set);
  _emit();
}

function _outsidePrompt(builds) {
  const n = builds.length;
  const title = n === 1
    ? "1 build isn't in this team. Copy it in?"
    : `${n} builds aren't in this team. Copy them in?`;
  const names = builds.map((b) => `<li>${escapeHtml(b.title || "Untitled build")}</li>`).join("");
  return showConfirmModal({
    title,
    body: names ? `<ul class="active-comps__outside">${names}</ul>` : "",
    confirmLabel: "Copy and make active",
    cancelLabel: "Cancel",
    confirmTone: "primary",
  });
}

/**
 * Flip a comp's Active state and return the new state. Turning one on first
 * checks for builds that live outside the comp's team: those are offered to be
 * copied in, and a cancelled prompt leaves everything as it was. Server refusals
 * are rethrown with their message for the caller to show.
 */
export async function toggleActive(comp, teamId) {
  if (!comp?.id || !teamId) return false;
  const api = _api();
  if (isActive(teamId, comp.id)) {
    await api.setCompActive(teamId, comp.id, false);
    _set(teamId, comp.id, false);
    return false;
  }
  const outside = (await api.compOutsideBuilds(comp.id)) || [];
  if (outside.length) {
    if (!(await _outsidePrompt(outside))) return false;
    await api.copyCompBuildsIntoTeam(comp.id);
  }
  await api.setCompActive(teamId, comp.id, true);
  _set(teamId, comp.id, true);
  return true;
}
