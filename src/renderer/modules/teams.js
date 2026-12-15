// Renderer team state — the single place the UI reads team session / membership
// / outbox from. Everything here works off state.folders, where a team's root
// folder carries { shared: true, teamId, role }.

import { state } from "./state.js";
import { loadAccessMap } from "./library/access.js";
import { refreshActive } from "./comps/active-comps.js";

/** Nearest ancestor (or self) that is a team root folder. */
export function teamRootFor(folderId, folders = state.folders) {
  let current = folderId ? folders.find((f) => f.id === folderId) : null;
  while (current) {
    if (current.teamId) return current;
    if (!current.parentId) return null;
    current = folders.find((f) => f.id === current.parentId);
  }
  return null;
}

/** The root folder for a team id, or null when the team has no local root yet. */
export function rootForTeam(teamId, folders = state.folders) {
  return folders.find((f) => f.teamId === teamId) || null;
}

/** True when folderId lives in a team the current user owns. */
export function isTeamOwner(folderId) {
  return teamRootFor(folderId)?.role === "owner";
}

/** Sidebar/badge label for a team root folder. */
export function teamLabel(folder) {
  return `Team: ${folder.name} · ${folder.role || "member"}`;
}

/** Ids of the teams the user is in, from state.teams. */
export function myTeamIds() {
  return (state.teams || []).map((t) => t?.team?.id).filter(Boolean);
}

/** Refresh session, teams, outbox and folders from main. Safe when sync is off. */
export async function loadTeamState() {
  // Membership may have changed; the Owner column refetches names on its next draw.
  _memberNameLoads.clear();
  state.teamSession = await window.desktopApi.getTeamSession().catch(() => null);
  if (!state.teamSession) {
    state.teams = [];
    state.outbox = {};
    state.folderAccess = {};
    state.syncAuthors = {};
    refreshActive([]).catch(() => {});
    return;
  }
  state.teams = await window.desktopApi.listTeams().catch(() => []);
  // Active comps aren't items, so a pull never brings them: re-read them with
  // the team list. Not awaited — the badges update when it lands, through
  // onActiveChange, rather than holding up every caller of this function.
  refreshActive(myTeamIds()).catch(() => {});
  state.outbox = await window.desktopApi.listOutbox().catch(() => ({}));
  // listTeams reconciles membership, so roots may have been created or detached.
  state.folders = await window.desktopApi.listFolders();
  // After the folders, not before: the map is keyed by folder id and main
  // resolves it over the same tree, so a stale read here would grey out the
  // wrong folders for one render.
  await loadAccessMap();
  await loadSyncAuthors();
}

/**
 * Who wrote each shared item, as main resolved it out of the sync state.
 *
 * Authorship only exists in main (`createdBy` is stamped on push and on pull),
 * and the smart-folder ownership filters have to answer it inside a synchronous
 * render pass — so it is fetched as one map rather than asked per build.
 *
 * A failed fetch leaves the map empty on purpose. Empty reads as "no entry" for
 * every build, which the evaluator treats as work made on this machine: the old
 * answer for your own library, and never a claim that somebody else wrote it.
 */
export async function loadSyncAuthors() {
  try {
    state.syncAuthors = (await window.desktopApi?.syncAuthorMap?.()) || {};
  } catch {
    state.syncAuthors = {};
  }
}

// teamId → the in-flight or finished member fetch, so each team is asked once.
const _memberNameLoads = new Map();

/**
 * Fill state.teamMemberNames from every team's member list, for the library
 * table's Owner column. Only that column needs names, so it asks when it draws
 * rather than every team load paying for it. `onLoaded` runs once per team
 * whose names arrive, so the caller can redraw.
 *
 * A failed fetch is forgotten, so the next draw tries again; until then that
 * team's owners stay blank rather than wrong.
 */
export function ensureTeamMemberNames(onLoaded) {
  if (!state.teamSession) return;
  for (const entry of state.teams || []) {
    const teamId = entry?.team?.id;
    if (!teamId || _memberNameLoads.has(teamId)) continue;
    const load = Promise.resolve(window.desktopApi?.listTeamMembers?.(teamId))
      .then((members) => {
        const names = { ...state.teamMemberNames };
        for (const m of members || []) {
          if (m?.userId) names[m.userId] = m.displayName || m.login || "";
        }
        state.teamMemberNames = names;
        onLoaded?.();
      })
      .catch(() => { _memberNameLoads.delete(teamId); });
    _memberNameLoads.set(teamId, load);
  }
}

/**
 * Restore badges for work still queued (or conflicted) after a restart, from
 * state.outbox. Only conflicts are seeded for folders: a conflicted entry is
 * sticky until the user resolves it, whereas a pending folder op has no
 * per-item "synced" event to clear its badge again (main suppresses those for
 * type "folder"), so a pending folder clock would never go away.
 */
export function seedSyncStatusFromOutbox() {
  for (const [teamId, entries] of Object.entries(state.outbox || {})) {
    for (const entry of entries || []) {
      const { itemId, type } = entry;
      if (type !== "build" && type !== "comp" && type !== "folder") continue;
      if (type === "folder") {
        if (!entry.conflict) continue;
        state.folderSyncStatus[itemId] = "conflict";
      } else {
        const statusMap = type === "build" ? "buildSyncStatus" : "compSyncStatus";
        state[statusMap][itemId] = entry.conflict ? "conflict" : "pending";
        if (!entry.conflict) continue;
      }
      state.conflicts[`${type}:${itemId}`] = {
        teamId, itemId, type, title: _itemTitle(type, itemId), current: entry.conflict,
      };
    }
  }
}

function _itemTitle(type, itemId) {
  const list = type === "build" ? state.builds : type === "comp" ? state.comps : state.folders;
  const item = (list || []).find((i) => i.id === itemId);
  return item?.title || item?.name || "";
}
