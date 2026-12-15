// Comp detail view — renders party lines panel + build pool.

import { state } from "../state.js";
import { escapeHtml } from "../utils.js";
import { wireCompDragDrop, destroyCompDragDrop } from "./comp-drag-drop.js";
import { roleBadgeHtml } from "../roleEstimator.js";
import { COMP_TAG_ICONS } from "../constants.js";
import { axiforgeIcon, checkIcon, chevronDownIcon, arrowLeftIcon, arrowUpTrayIcon, clipboardDocumentIcon, globeAltIcon, partyNumberIcon, shareIcon } from "../library/heroicons.js";
import { renderMiniBuildCard, renderMissingMiniBuildCard } from "../mini-build-card.js";
import { pickWebhooks } from "../webhook-picker.js";
import { compShareDisabledTooltip } from "../share-gate.js";
import { compPublishStatus, buildLookup, publishBadgeHtml } from "../publish-status.js";
import { publishButtonState, queueItemFor, connectionFrom, applyPublishButton } from "../publish-button.js";
import { computeCompPartyCoverage, buildPartyCoverageHTML, bindPartyCoverageEvents, closePartyCoverageExpand } from "./comp-boon-coverage.js";
import { openCompTagPopover, closeCompTagPopover, renderCompTagsRow } from "./comp-tags.js";
import { renderCompTabs, mountCompNotes } from "./comp-notes.js";
import { teamRootFor } from "../teams.js";
import { isActive, toggleActive } from "./active-comps.js";
import { showToast as showNotice } from "../library/toast.js";
import { listSmartFolders, matchesSmartFolder, ruleContext } from "../library/smart-folders.js";
import { compsContainingBuild } from "./comp-membership.js";
import { compSources, folderPathText } from "../build-sources.js";
import { foreignFolderChipHtml } from "../build-source-chips.js";
import { showCompSourcesModal, showBuildSourcesModal } from "../build-sources-modal.js";
import {
  getEliteSpecName,
  getSpecIcon,
  getSpecIconColored,
  getDisplayName,
  resolveStatPackage,
  getRuneName,
} from "../build-helpers.js";
import { professionSeriesStyle, slotSeriesStyle, SLOT_ROLES } from "../../../shared/professions.js";

let _callbacks = {};
let _notesDebounceTimer = null;
let _activeCtxMenu = null;
let _justDropped = false;
let _hoverTimer = null;
let _activeHoverCard = null;
let _cleanupResize = null;
let _lastSavedAt = null;
let _saveStatusInterval = null;

const SPLIT_KEY = "axiforge-comp-panel-split";
const SPLIT_DEFAULT = 40; // percent
const SPLIT_MIN_PX = 344; // fits P# label + 5 slots + controls + padding
const SPLIT_MAX_PCT = 72;

function getSavedSplit() {
  const v = parseFloat(localStorage.getItem(SPLIT_KEY));
  return isNaN(v) ? SPLIT_DEFAULT : Math.min(SPLIT_MAX_PCT, Math.max(0, v));
}

function clampSplitPct(pct, bodyWidth) {
  const minPct = bodyWidth > 0 ? (SPLIT_MIN_PX / bodyWidth) * 100 : SPLIT_MIN_PX;
  return Math.min(SPLIT_MAX_PCT, Math.max(minPct, pct));
}

function wireResizeHandle(container) {
  if (_cleanupResize) { _cleanupResize(); _cleanupResize = null; }

  const handle = container.querySelector(".comp-detail__resize-handle");
  const body   = container.querySelector(".comp-detail__body");
  const party  = container.querySelector(".comp-detail__party-panel");
  if (!handle || !body || !party) return;

  const bodyWidth = body.getBoundingClientRect().width;
  party.style.width = `${clampSplitPct(getSavedSplit(), bodyWidth)}%`;

  let dragging = false;

  function onMouseMove(e) {
    if (!dragging) return;
    const rect = body.getBoundingClientRect();
    const pct = clampSplitPct(((e.clientX - rect.left) / rect.width) * 100, rect.width);
    party.style.width = `${pct}%`;
  }

  function onMouseUp() {
    if (!dragging) return;
    dragging = false;
    handle.classList.remove("comp-detail__resize-handle--dragging");
    document.body.style.cursor = "";
    document.body.style.userSelect = "";
    const rect = body.getBoundingClientRect();
    const pct = (party.getBoundingClientRect().width / rect.width) * 100;
    localStorage.setItem(SPLIT_KEY, String(pct));
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
  }

  function onMouseDown(e) {
    e.preventDefault();
    dragging = true;
    handle.classList.add("comp-detail__resize-handle--dragging");
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  handle.addEventListener("mousedown", onMouseDown);

  _cleanupResize = () => {
    handle.removeEventListener("mousedown", onMouseDown);
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);
  };
}

/**
 * Store callbacks for detail actions.
 * @param {{ onBack: Function, onRerender: Function, onOpenBuild: Function }} callbacks
 */
export function initCompDetail(callbacks) {
  _callbacks = callbacks || {};
}

// ─── Toast ────────────────────────────────────────────────────────────────────

let _toastEl = null;
let _toastTimer = null;
function showToast(message) {
  if (!_toastEl) {
    _toastEl = document.createElement("div");
    _toastEl.className = "lib-toast";
    document.body.appendChild(_toastEl);
  }
  _toastEl.textContent = message;
  _toastEl.className = "lib-toast lib-toast--success";
  void _toastEl.offsetWidth;
  _toastEl.classList.add("lib-toast--visible");
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => { _toastEl.classList.remove("lib-toast--visible"); }, 2000);
}

// ─── Discord Status ───────────────────────────────────────────────────────────

function showDiscordStatus(msg, isError = false) {
  const el = document.getElementById("compDiscordStatus");
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle("comp-detail__discord-status--error", isError);
  if (!isError) {
    setTimeout(() => { el.textContent = ""; }, 3000);
  }
}

// ─── Webhook Picker ───────────────────────────────────────────────────────────

// Multi-select webhook picker. Resolves to an array of selected ids, or null if cancelled.
// ─── Context Menu ────────────────────────────────────────────────────────────

function closeCompCtxMenu() {
  if (_activeCtxMenu) {
    _activeCtxMenu.remove();
    _activeCtxMenu = null;
  }
}

// ─── Slot Hover Card ──────────────────────────────────────────────────────────

function closeHoverCard() {
  if (_hoverTimer) { clearTimeout(_hoverTimer); _hoverTimer = null; }
  if (_activeHoverCard) { _activeHoverCard.remove(); _activeHoverCard = null; }
}

function showSlotHoverCard(slotEl, build) {
  const card = document.createElement("div");
  card.className = "comp-slot-hover-card axi-picker__pop axi-picker__pop--fixed";
  card.setAttribute("style", professionSeriesStyle(build.profession));

  const icon = getSpecIcon(build);
  const name = escapeHtml(getDisplayName(build));
  const eliteSpec = getEliteSpecName(build);
  const profLine = [eliteSpec, build.profession].filter(Boolean).join(" · ");
  const gameMode = build.gameMode || "pve";
  const statPackage = resolveStatPackage(build);
  const runeName = getRuneName(build, state.upgradeCatalog);
  const relicName = build.equipment?.relic || "";
  const tags = build.tags || [];

  const equipParts = [];
  if (statPackage) equipParts.push(`<span class="comp-hover__stat">${escapeHtml(statPackage)}</span>`);
  if (runeName)    equipParts.push(`<span class="comp-hover__equip">${escapeHtml(runeName)}</span>`);
  if (relicName)   equipParts.push(`<span class="comp-hover__equip">${escapeHtml(relicName)}</span>`);

  const tagPills = tags.map((t) => `<span class="comp-hover__tag axi-chip axi-chip--meta">${escapeHtml(t)}</span>`).join("");
  const roleBadge = roleBadgeHtml(build, state.upgradeCatalog);

  card.innerHTML = `
    <div class="comp-hover__header">
      <span class="comp-hover__icon">${icon}</span>
      <div class="comp-hover__title-group">
        <span class="comp-hover__name">${name}</span>
        ${profLine ? `<span class="comp-hover__prof">${escapeHtml(profLine)}</span>` : ""}
      </div>
      <span class="comp-hover__mode axi-chip">${escapeHtml(gameMode)}</span>
    </div>
    ${equipParts.length ? `<div class="comp-hover__equip-row">${equipParts.join('<span class="comp-hover__sep">·</span>')}</div>` : ""}
    ${tagPills ? `<div class="comp-hover__tags">${tagPills}</div>` : ""}
    ${roleBadge ? `<div class="comp-hover__role">${roleBadge}</div>` : ""}
  `;

  card.style.visibility = "hidden";
  document.body.appendChild(card);
  _activeHoverCard = card;

  // Position above the slot, clamped to viewport
  const sr = slotEl.getBoundingClientRect();
  const cr = card.getBoundingClientRect();
  const vw = window.innerWidth;
  let top = sr.top - cr.height - 8;
  let left = sr.left + sr.width / 2 - cr.width / 2;
  if (top < 4) top = sr.bottom + 8;
  if (left < 4) left = 4;
  if (left + cr.width > vw - 4) left = vw - cr.width - 4;
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
  card.style.visibility = "";
}

function showSlotContextMenu(x, y, comp, lineId, slotIdx) {
  closeCompCtxMenu();

  const menu = document.createElement("div");
  menu.className = "lib-ctx-menu";
  menu.style.position = "fixed";
  menu.style.zIndex = "9999";
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;

  // Remove from Line
  const removeItem = document.createElement("div");
  removeItem.className = "lib-ctx-item";
  removeItem.innerHTML =
    `<span class="lib-ctx-item__icon"></span>` +
    `<span class="lib-ctx-item__label">Remove from Line</span>`;
  removeItem.addEventListener("click", async (e) => {
    e.stopPropagation();
    closeCompCtxMenu();
    const line = (comp.partyLines || []).find((pl) => pl.id === lineId);
    if (!line) return;
    const slots = [...(line.slots || [])];
    slots.splice(slotIdx, 1);
    line.slots = slots;
    await saveAndSync(comp);
    _callbacks.onRerender?.();
  });
  menu.appendChild(removeItem);

  // Open Build
  const line = (comp.partyLines || []).find((pl) => pl.id === lineId);
  const buildId = line?.slots?.[slotIdx];
  const build = buildId ? resolveBuild(buildId) : null;

  if (build) {
    const openItem = document.createElement("div");
    openItem.className = "lib-ctx-item";
    openItem.innerHTML =
      `<span class="lib-ctx-item__icon"></span>` +
      `<span class="lib-ctx-item__label">Open Build</span>`;
    openItem.addEventListener("click", (e) => {
      e.stopPropagation();
      closeCompCtxMenu();
      _callbacks.onOpenBuild?.(build);
    });
    menu.appendChild(openItem);
  }

  document.body.appendChild(menu);
  _activeCtxMenu = menu;

  // Reposition if overflowing viewport
  const rect = menu.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (rect.right > vw) menu.style.left = `${Math.max(0, vw - rect.width - 4)}px`;
  if (rect.bottom > vh) menu.style.top = `${Math.max(0, vh - rect.height - 4)}px`;

  // Close on click elsewhere
  const onDocClick = (e) => {
    if (_activeCtxMenu && !_activeCtxMenu.contains(e.target)) {
      closeCompCtxMenu();
      document.removeEventListener("click", onDocClick, true);
    }
  };
  // Use setTimeout so the current contextmenu event doesn't immediately close it
  setTimeout(() => document.addEventListener("click", onDocClick, true), 0);

  // Close on Escape
  const onKeydown = (e) => {
    if (e.key === "Escape") {
      closeCompCtxMenu();
      document.removeEventListener("keydown", onKeydown);
    }
  };
  document.addEventListener("keydown", onKeydown);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function getTotalCapacity(comp) {
  if (!comp.partyLines) return 0;
  return comp.partyLines.reduce((sum, pl) => sum + (pl.capacity || 0), 0);
}

export function getTotalFilledSlots(comp) {
  if (!comp.partyLines) return 0;
  return comp.partyLines.reduce((sum, pl) => sum + (pl.slots || []).length, 0);
}

// A party-line slot holds either a build id (a UUID) or a category reference encoded
// as "tag:<categoryId>". Category UUIDs never contain the prefix, so the encoding is
// unambiguous. A tag slot is a single placeholder showing the category's icon — it
// stands for "one of these builds" rather than expanding into every member.
export const TAG_SLOT_PREFIX = "tag:";

export function isTagSlot(slotId) {
  return typeof slotId === "string" && slotId.startsWith(TAG_SLOT_PREFIX);
}

export function tagSlotCategoryId(slotId) {
  return isTagSlot(slotId) ? slotId.slice(TAG_SLOT_PREFIX.length) : null;
}

export function makeTagSlot(categoryId) {
  return TAG_SLOT_PREFIX + categoryId;
}

/**
 * Pure data mutation: drop a category onto a party line as a single icon slot.
 * Mirrors the single-build drop rules — expands the line's capacity to fit and refuses
 * to push total filled slots past the global cap of 50. The category must exist on the
 * comp.
 *
 * @returns {boolean} whether a slot was added.
 */
export function addCategorySlotToLine(comp, categoryId, lineId) {
  const line = (comp.partyLines || []).find((pl) => pl.id === lineId);
  if (!line) return false;
  const category = (comp.categories || []).find((c) => c.id === categoryId);
  if (!category) return false;
  if (getTotalFilledSlots(comp) >= 50) return false;

  line.slots = [...(line.slots || []), makeTagSlot(categoryId)];
  if (line.slots.length > (line.capacity || 5)) {
    line.capacity = line.slots.length;
  }
  return true;
}

/**
 * Pure data mutation: move a build slot from one party line to another.
 * Expands the destination line's capacity if it is already full.
 * Returns true if the move was applied, false if it was a no-op.
 */
export function applyMoveSlotBetweenLines(comp, buildId, fromLineId, fromSlotIdx, toLineId) {
  if (fromLineId === toLineId) return false;
  const fromLine = (comp.partyLines || []).find((pl) => pl.id === fromLineId);
  const toLine = (comp.partyLines || []).find((pl) => pl.id === toLineId);
  if (!fromLine || !toLine) return false;
  if ((toLine.slots || []).length >= (toLine.capacity || 5)) {
    toLine.capacity = (toLine.slots || []).length + 1;
  }
  const fromSlots = [...(fromLine.slots || [])];
  fromSlots.splice(fromSlotIdx, 1);
  fromLine.slots = fromSlots;
  // Shrink source capacity back to natural size after removing a build
  fromLine.capacity = Math.max(5, fromLine.slots.length);
  toLine.slots = [...(toLine.slots || []), buildId];
  return true;
}

function resolveBuild(buildId) {
  return state.builds.find((b) => b.id === buildId) || null;
}

function formatTimeAgo(date) {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

function updateSaveStatusText() {
  const el = document.getElementById("compSaveStatus");
  if (!el || !_lastSavedAt) return;
  el.textContent = `Saved ${formatTimeAgo(_lastSavedAt)}`;
  el.classList.remove("comp-detail__save-status--saving");
}

function showSaving() {
  const el = document.getElementById("compSaveStatus");
  if (!el) return;
  el.textContent = "Saving\u2026";
  el.classList.add("comp-detail__save-status--saving");
}

function startSaveStatusTicker() {
  if (_saveStatusInterval) clearInterval(_saveStatusInterval);
  _saveStatusInterval = setInterval(updateSaveStatusText, 5000);
}

// Publish mark beside the comp's Copy link button. Reads state.builds, so a member
// edit made elsewhere shows the next time the detail view draws.
function renderCompPublishBadge() {
  const el = document.getElementById("compPublishBadge");
  if (!el || !state.activeComp) return;
  const { status, reason } = compPublishStatus(state.activeComp, buildLookup(state.builds));
  el.innerHTML = publishBadgeHtml(status, { reason, editor: true });
  renderCompPublishButton();
  renderCompShareGates();
}

function compShareTipFor(comp) {
  return compShareDisabledTooltip(comp, state.builds, queueItemFor(state.publishQueue, "comp", comp.id)?.state || null);
}

// The share menu's gates follow the publish queue and receipt: a save, a
// queued upload or a finished publish changes them without a full redraw.
function renderCompShareGates() {
  const comp = state.activeComp;
  const menu = document.querySelector("#comps-container .comp-share-dropdown__menu");
  if (!menu || !comp) return;
  const setGate = (btn, tip) => {
    if (!btn) return;
    // A share in progress (data-busy) disabled its own button; a queue
    // snapshot mid-share must not re-enable it, or a second click posts twice.
    btn.disabled = Boolean(tip) || btn.dataset.busy === "1";
    if (tip) btn.title = tip; else btn.removeAttribute("title");
  };
  const shareTip = compShareTipFor(comp);
  setGate(menu.querySelector("[data-action='share-discord']"), shareTip);
  setGate(menu.querySelector("[data-action='copy-plaintext']"), shareTip);
  setGate(menu.querySelector("[data-action='copy-published-link']"), comp.publishedFileId ? null : "Publish first");
}

// The comp board's Copy link button (publish on save).
export function compPublishView(comp, snapshot, onboarding) {
  const { status } = compPublishStatus(comp, buildLookup(state.builds || []));
  return publishButtonState({
    queueItem: queueItemFor(snapshot, "comp", comp?.id),
    receipt: status,
    connection: connectionFrom(onboarding, teamRootFor(comp?.folderId)),
  });
}

function renderCompPublishButton() {
  const btn = document.getElementById("compPublishBtn");
  if (!btn || !state.activeComp) return;
  applyPublishButton(btn, compPublishView(state.activeComp, state.publishQueue, state.onboarding));
}

// renderer.js dispatches this after every publish-queue snapshot. Both
// renderers return early when the comp view isn't open. Guarded: node-env
// tests (comp-move-slot.test.js) require this module without a window.
if (typeof window !== "undefined") {
  window.addEventListener("axi:publish-status", () => renderCompPublishBadge());
}

async function saveAndSync(comp) {
  showSaving();
  const saved = await window.desktopApi.saveComp(comp);
  state.activeComp = saved;
  state.comps = await window.desktopApi.listComps();
  _lastSavedAt = new Date();
  updateSaveStatusText();
  renderCompPublishBadge();
  return saved;
}

// ─── Rendering ────────────────────────────────────────────────────────────────

/**
 * Render the comp detail view into #comps-container.
 */
export function renderCompDetail() {
  destroyCompDragDrop();
  closeCompCtxMenu();
  closeHoverCard();
  closeCategoryHoverCard();
  closePartyCoverageExpand();
  closeCompTagPopover();
  if (_cleanupResize) { _cleanupResize(); _cleanupResize = null; }
  if (_saveStatusInterval) { clearInterval(_saveStatusInterval); _saveStatusInterval = null; }
  _lastSavedAt = null;

  const container = document.getElementById("comps-container");
  if (!container) return;

  const comp = state.activeComp;
  if (!comp) return;

  const totalCap = getTotalFilledSlots(comp);
  const activeTab = state.compPrefs.detailTab === "notes" ? "notes" : "comp";
  const compShareTip = compShareTipFor(comp);

  container.innerHTML = `
    <div class="comp-detail">
      <nav class="subnav subnav--visible comp-detail__bar">
        <button type="button" class="subnav__back" data-action="back">
          <span class="subnav__icon">${arrowLeftIcon}</span><span>Comps</span>
        </button>
        ${renderCompTabs(activeTab, { hasNotes: Boolean(comp.notes?.trim()) })}
        <div class="subnav__actions">
        <span class="subnav__save-status comp-detail__save-status" id="compSaveStatus"></span>
        <div class="comp-share-dropdown">
          <button type="button" class="axi-btn axi-btn--ghost comp-share-dropdown__trigger" data-action="share-toggle">
            Share ${chevronDownIcon}
          </button>
          <div class="comp-share-dropdown__menu axi-picker__pop">
            <button type="button" class="comp-share-dropdown__item axi-picker__opt" data-action="copy-share-code">
              ${axiforgeIcon} AxiCode
            </button>
            <button type="button" class="comp-share-dropdown__item axi-picker__opt" data-action="share-discord"${compShareTip ? ` disabled title="${compShareTip}"` : ""}>
              ${arrowUpTrayIcon} Discord Embed
            </button>
            <button type="button" class="comp-share-dropdown__item axi-picker__opt" data-action="copy-plaintext"${compShareTip ? ` disabled title="${compShareTip}"` : ""}>
              ${clipboardDocumentIcon} Discord Plaintext
            </button>
            <div class="comp-share-dropdown__divider"></div>
            <button type="button" class="comp-share-dropdown__item axi-picker__opt" data-action="copy-published-link"${comp.publishedFileId ? "" : ' disabled title="Publish first"'}>
              ${globeAltIcon} Published Link
            </button>
          </div>
        </div>
        <button type="button" class="axi-btn axi-btn--ghost publish-btn" id="compPublishBtn" data-action="copy">Copy link</button>
        <span id="compPublishBadge" class="comp-publish-badge"></span>
        <span class="comp-detail__discord-status" id="compDiscordStatus"></span>
        </div>
      </nav>
      ${renderCompToolbar(comp)}
      ${activeTab === "notes" ? `
      <div class="comp-detail__notes-tab" id="compNotesMount"></div>
      ` : `
      <div class="comp-detail__body comp-detail__body--panels">
        <section class="axi-panel comp-detail__party-panel">
          <div class="comp-detail__panel-head">
            <span class="comp-detail__panel-title">Party Lines</span>
            <span class="comp-detail__slot-counter"><b>${totalCap}/50</b> slots filled</span>
          </div>
          <div class="comp-detail__party-scroll">
            ${renderPartyLines(comp, totalCap)}
          </div>
        </section>
        <div class="comp-detail__resize-handle" title="Drag to resize"></div>
        <section class="axi-panel comp-detail__pool-panel">
          ${renderBuildPool(comp)}
        </section>
      </div>
      `}
    </div>
  `;

  bindDetailEvents(container, comp);
  renderCompPublishBadge();

  // Initialize save status badge from comp's updatedAt
  if (!_lastSavedAt && comp.updatedAt) {
    _lastSavedAt = new Date(comp.updatedAt);
  }
  updateSaveStatusText();
  startSaveStatusTicker();

  // The Notes tab replaces the board, so none of the board wiring below applies.
  if (activeTab === "notes") {
    mountCompNotes(container.querySelector("#compNotesMount"), comp, (c) => {
      if (_notesDebounceTimer) clearTimeout(_notesDebounceTimer);
      _notesDebounceTimer = setTimeout(() => { saveAndSync(c); }, 300);
    });
    return;
  }

  wireResizeHandle(container);

  wireCompDragDrop({
    async onDropBuildToLine(buildId, lineId) {
      const line = (comp.partyLines || []).find((pl) => pl.id === lineId);
      if (!line) return;
      const slots = line.slots || [];
      if (slots.length >= (line.capacity || 5)) {
        line.capacity = slots.length + 1;
      }
      if (getTotalFilledSlots(comp) >= 50) return;
      _justDropped = true;
      setTimeout(() => { _justDropped = false; }, 200);
      line.slots = [...slots, buildId];
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    },
    async onDropCategoryToLine(categoryId, lineId) {
      if (!addCategorySlotToLine(comp, categoryId, lineId)) return;
      _justDropped = true;
      setTimeout(() => { _justDropped = false; }, 200);
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    },
    async onRemoveSlotFromLine(lineId, slotIdx) {
      const line = (comp.partyLines || []).find((pl) => pl.id === lineId);
      if (!line) return;
      const slots = [...(line.slots || [])];
      slots.splice(slotIdx, 1);
      line.slots = slots;
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    },
    async onReorderSlotsInLine(lineId, newSlots) {
      const line = (comp.partyLines || []).find((pl) => pl.id === lineId);
      if (!line) return;
      line.slots = newSlots;
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    },
    async onMoveSlotToLine(buildId, fromLineId, fromSlotIdx, toLineId) {
      if (!applyMoveSlotBetweenLines(comp, buildId, fromLineId, fromSlotIdx, toLineId)) {
        // Slot was returned to its original line (same fromLineId/toLineId) — the DOM
        // item was already removed by onAdd, so re-render to restore the correct visual.
        _callbacks.onRerender?.();
        return;
      }
      _justDropped = true;
      setTimeout(() => { _justDropped = false; }, 200);
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    },
    async onReorderLines(oldIdx, newIdx) {
      if (oldIdx === newIdx) return;
      const lines = comp.partyLines || [];
      if (oldIdx < 0 || oldIdx >= lines.length) return;
      if (newIdx < 0 || newIdx >= lines.length) return;
      const [moved] = lines.splice(oldIdx, 1);
      lines.splice(newIdx, 0, moved);
      comp.partyLines = lines;
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    },
  });

  // Async patch: compute boon coverage and patch into the placeholder
  if (_callbacks.getCatalog) {
    const compIdAtRender = comp.id;
    (async () => {
      let data;
      try {
        data = await computeCompPartyCoverage(
          comp, state.builds, state.catalogCache, _callbacks.getCatalog, state.upgradeCatalog
        );
      } catch (err) {
        console.error("[comp-boon-coverage] computation failed", err);
        return;
      }
      // Guard: bail if user navigated away or opened a different comp
      if (state.activeComp?.id !== compIdAtRender) return;
      const bodyEl = container.querySelector("#comp-boon-coverage-body");
      if (!bodyEl) return;
      bodyEl.innerHTML = buildPartyCoverageHTML(data);
      bindPartyCoverageEvents(bodyEl);
    })();
  }
}

/**
 * The comp's name and tags, in a toolbar panel below the bar.
 *
 * They used to ride in the topbar and a band under it. The build editor puts a
 * build's name in a `.panel--toolbar` and leaves its subnav to navigation and
 * actions, so a comp's name goes in the same place for the same reason: the bar
 * is a row of one-height controls, and a title is neither.
 *
 * The name is a plain input rather than the old click-to-edit span — once it
 * sits in a labelled field next to the tags there is nothing for the swap to
 * buy, and an input is what the Build Title field is.
 */
function renderCompToolbar(comp) {
  return `
    <section class="panel panel--toolbar comp-detail__toolbar">
      <div class="toolbar-grid comp-detail__toolbar-grid">
        <label>Comp Name
          <input type="text" data-action="edit-name" placeholder="Untitled Comp"
                 value="${escapeHtml(comp.name || "")}" />
        </label>
        <label>Tags
          ${renderCompTagsRow(comp)}
        </label>
        ${renderActiveToggle(comp)}
      </div>
    </section>
  `;
}

// ─── Active ───────────────────────────────────────────────────────────────────
// An active team comp is one the team's linked guilds see in AxiDPS. Only team
// comps can be active; a personal one shows the switch off and says why.

function _compTeamId(comp) {
  return teamRootFor(comp?.folderId)?.teamId || null;
}

const PERSONAL_ACTIVE_HINT = "Move this comp to a team to make it active.";

function renderActiveToggle(comp) {
  // Without team sync there are no teams to be active in, so no switch at all.
  if (!state.teamSession) return "";
  const teamId = _compTeamId(comp);
  const on = isActive(teamId, comp.id);
  return `
    <label class="comp-detail__active">Active
      <button type="button" class="axi-switch" role="switch" aria-checked="${on}"
              data-action="toggle-active"${teamId ? "" : ` disabled title="${PERSONAL_ACTIVE_HINT}"`}>
        <span class="axi-switch__knob"></span>
      </button>
      ${teamId ? "" : `<span class="comp-detail__active-hint">${PERSONAL_ACTIVE_HINT}</span>`}
    </label>
  `;
}

/** Put the open comp's switch on what the cache says, without a redraw. */
export function syncActiveToggle() {
  const btn = document.querySelector("#comps-container [data-action='toggle-active']");
  const comp = state.activeComp;
  if (!btn || !comp || btn.dataset.busy) return;
  btn.setAttribute("aria-checked", String(isActive(_compTeamId(comp), comp.id)));
}

async function _onToggleActive(btn) {
  const comp = state.activeComp;
  const teamId = _compTeamId(comp);
  if (!comp || !teamId || btn.dataset.busy) return;
  const buildIdsBefore = JSON.stringify(comp.buildIds || []);
  btn.dataset.busy = "1";
  btn.disabled = true;
  try {
    await toggleActive(comp, teamId);
  } catch (err) {
    showNotice(err?.message || String(err), "error");
  } finally {
    delete btn.dataset.busy;
    btn.disabled = false;
  }
  // Copying outside builds in rewires the comp to the copies, so its pool now
  // shows different builds: reload and redraw. Otherwise just set the switch.
  const comps = await window.desktopApi.listComps().catch(() => null);
  const fresh = comps?.find((c) => c.id === comp.id);
  if (comps && fresh && JSON.stringify(fresh.buildIds || []) !== buildIdsBefore) {
    state.comps = comps;
    state.builds = await window.desktopApi.listBuilds().catch(() => state.builds);
    if (state.activeComp?.id === comp.id) state.activeComp = fresh;
    _callbacks.onRerender?.();
    return;
  }
  syncActiveToggle();
}

function renderPartyLines(comp, totalCap) {
  const lines = comp.partyLines || [];
  const lineRows = lines
    .map((pl, idx) => renderPartyLine(comp, pl, idx, totalCap))
    .join("");

  const canAdd = totalCap < 50;  // totalCap is now filled slots
  const collapsed = state.compPrefs.boonCoverageCollapsed;
  return `
    ${lineRows}
    <div class="comp-line comp-line--add ${canAdd ? "" : "comp-line--disabled"}"
         data-action="add-line">
      <span class="comp-line__add-text">+ Add Line</span>
    </div>
    <div class="comp-line-trash">
      <span class="comp-line-trash__text">Remove</span>
    </div>
    <div class="comp-boon-cov">
      <div class="comp-boon-cov__header" data-action="toggle-boon-coverage">
        <span class="comp-boon-cov__chevron">${collapsed ? "▸" : "▾"}</span>
        <span class="comp-boon-cov__title">PARTY COVERAGE</span>
      </div>
      <div class="comp-boon-cov__body${collapsed ? " comp-boon-cov__body--hidden" : ""}"
           id="comp-boon-coverage-body">
      </div>
    </div>
  `;
}

function renderPartyLine(comp, pl, idx, totalCap) {
  const capacity = pl.capacity || 5;
  const slots = pl.slots || [];

  const slotBoxes = [];

  // Filled slots
  for (let i = 0; i < slots.length && i < capacity; i++) {
    const buildId = slots[i];
    // `slots` is meant to be dense — the editor splices on removal and pads with
    // empty boxes past slots.length — but a record can still arrive with a hole
    // in it (an import, a sync payload, a hand-edited comps.json). Draw the hole
    // as an empty slot instead of reading .length off null, which threw out of
    // renderCompDetail and left the whole comps page blank.
    if (!buildId) {
      slotBoxes.push(
        `<div class="comp-slot comp-slot--empty" data-action="click-empty-slot" data-line-id="${escapeHtml(pl.id)}">
          <span class="comp-slot__plus">+</span>
        </div>`
      );
      continue;
    }
    if (isTagSlot(buildId)) {
      const category = (comp.categories || []).find((c) => c.id === tagSlotCategoryId(buildId));
      const label = escapeHtml(category?.name || "Tag");
      const iconHtml = category?.icon
        ? `<img class="comp-slot__tag-img" src="${escapeHtml(category.icon)}" alt="${label}" draggable="false" />`
        : `<span class="comp-slot__tag-text">${label.slice(0, 3)}</span>`;
      slotBoxes.push(
        `<div class="comp-slot comp-slot--filled comp-slot--tag" title="${label}"
              data-action="click-filled-slot" data-line-id="${escapeHtml(pl.id)}" data-slot-idx="${i}"
              data-build-id="${escapeHtml(buildId)}" data-tag-slot="${escapeHtml(tagSlotCategoryId(buildId) || "")}">
          <span class="comp-slot__icon">${iconHtml}</span>
        </div>`
      );
      continue;
    }
    const build = resolveBuild(buildId);
    if (build) {
      const slotColor = (comp.buildColors || {})[buildId] || "normal";
      const icon = getSpecIconColored(build, slotColor);
      const seriesStyle = slotSeriesStyle(slotColor, build.profession);
      const title = escapeHtml(build.title || "Untitled");
      // A slot is a 42px icon box -- no room for the pool's folder chip. It gets
      // a corner marker instead, and says where the build lives in its tooltip,
      // so the fact survives at the one size where the chip cannot.
      const foreign = (build.folderId || null) !== (comp.folderId || null);
      const slotTitle = foreign
        ? `${title} — from ${escapeHtml(folderPathText(build.folderId) || "Library root")}`
        : title;
      slotBoxes.push(
        `<div class="comp-slot comp-slot--filled ${foreign ? "comp-slot--foreign" : ""}" title="${slotTitle}" style="${escapeHtml(seriesStyle)}"
              data-action="click-filled-slot" data-line-id="${escapeHtml(pl.id)}" data-slot-idx="${i}" data-build-id="${escapeHtml(buildId)}">
          <span class="comp-slot__icon">${icon}</span>
        </div>`
      );
    } else {
      // Build reference not found — show as missing
      const truncId = buildId.length > 8 ? buildId.slice(0, 8) + "\u2026" : buildId;
      slotBoxes.push(
        `<div class="comp-slot comp-slot--missing" title="Missing build (${escapeHtml(truncId)})">
          <span class="comp-slot__missing-icon">?</span>
        </div>`
      );
    }
  }

  // Empty slots — fill the current row (multiple of 5), not the full capacity
  const filledCount = Math.min(slots.length, capacity);
  const visibleCapacity = Math.max(5, Math.ceil(Math.max(filledCount, 1) / 5) * 5);
  for (let i = filledCount; i < visibleCapacity; i++) {
    slotBoxes.push(
      `<div class="comp-slot comp-slot--empty" data-action="click-empty-slot" data-line-id="${escapeHtml(pl.id)}">
        <span class="comp-slot__plus">+</span>
      </div>`
    );
  }

  const multiRow = filledCount > 5;
  return `
    <div class="comp-line${multiRow ? " comp-line--multirow" : ""}" data-line-id="${escapeHtml(pl.id)}">
      <span class="comp-line__label">${partyNumberIcon(idx + 1)}</span>
      <div class="comp-line__slots" data-capacity="${capacity}">${slotBoxes.join("")}</div>
      <div class="comp-line__controls">
        <button type="button" class="comp-line__btn" data-action="duplicate-line"
                data-line-id="${escapeHtml(pl.id)}" title="Duplicate line">&#10697;</button>
        <button type="button" class="comp-line__btn comp-line__btn--remove" data-action="remove-line"
                data-line-id="${escapeHtml(pl.id)}" title="Remove line">&times;</button>
      </div>
    </div>
  `;
}

// ─── Build Pool ──────────────────────────────────────────────────────────────

function renderBuildPool(comp) {
  // Builds in this comp are those listed in comp.buildIds
  const buildIdSet = new Set(comp.buildIds || []);
  const compBuilds = state.builds.filter((b) => buildIdSet.has(b.id));
  const search = (state.compPoolSearch || "").toLowerCase();

  const poolEntries = compBuilds.map((build) => ({ type: "build", build }));

  // Filter by search (missing builds don't match searches)
  const filtered = poolEntries.filter((entry) => {
    if (entry.type === "missing") return !search;
    const b = entry.build;
    if (!search) return true;
    const name = (b.title || "").toLowerCase();
    const prof = (b.profession || "").toLowerCase();
    const elite = (getEliteSpecName(b) || "").toLowerCase();
    return name.includes(search) || prof.includes(search) || elite.includes(search);
  });

  const buildColors = comp.buildColors || {};

  const cards = filtered.map((entry) => {
    if (entry.type === "missing") return renderMissingMiniBuildCard(entry.id);
    const b = entry.build;
    const otherComps = (state.comps || []).filter(
      (c) => c.id !== comp.id && (c.buildIds || []).includes(b.id),
    );
    const totalComps = otherComps.length + 1;
    const otherNames = otherComps.map((c) => c.name || "Untitled Comp");
    const tooltip = totalComps === 1
      ? "Linked build — lives in your library"
      : `Linked in ${totalComps} comps: ${[comp.name, ...otherNames].join(", ")}`;
    const label = totalComps > 1 ? `${totalComps} comps` : "linked";
    return renderMiniBuildCard(b, state.upgradeCatalog, {
      linkBadge: { label, tooltip },
      sourceBadge: foreignFolderChipHtml(b, comp),
      slotColor: buildColors[b.id] || null,
      showColorPicker: true,
    });
  }).join("");

  return `
    <div class="comp-pool">
      <div class="comp-pool-header">
        <span class="comp-pool-title">BUILDS <span class="comp-pool-count">(${compBuilds.length})</span></span>
        <div class="comp-pool-header__right">
          <input type="text" class="comp-pool-search axi-input" placeholder="Search..."
                 value="${escapeHtml(state.compPoolSearch || "")}" data-action="pool-search" />
          ${_sourcesButtonHtml(comp)}
          <button type="button" class="comp-pool-add axi-btn axi-btn--ghost" data-action="pool-add">+ Add</button>
        </div>
      </div>
      ${renderCategoryRow(comp)}
      <div class="comp-pool-list">
        ${cards || '<p class="comp-pool-empty">No builds in pool</p>'}
      </div>
    </div>
  `;
}

/**
 * The way into the sources matrix. Offered only when the comp actually draws on
 * more than one folder -- for a comp whose builds all live beside it the matrix
 * would be three rows all saying "here", which is a button that teaches you not
 * to press it.
 */
function _sourcesButtonHtml(comp) {
  const { externalCount } = compSources(comp);
  if (!externalCount) return "";
  return `<button type="button" class="comp-pool-sources" data-action="pool-sources"
    title="${externalCount} build${externalCount === 1 ? "" : "s"} in this comp come from other folders"
    >Sources <span class="comp-pool-sources__count">${externalCount}</span></button>`;
}

// ─── Build Categories ─────────────────────────────────────────────────────────
// A category is a comp-scoped, named group of the comp's own builds. Each renders
// as a draggable chip; dropping it on a line adds all of its builds at once. The
// chip count reflects only builds still present in the pool.

function categoryBuildCount(comp, category) {
  const inComp = new Set(comp.buildIds || []);
  return (category.buildIds || []).filter((id) => inComp.has(id)).length;
}

function renderCategoryRow(comp) {
  const categories = comp.categories || [];
  const chips = categories.map((cat) => {
    const count = categoryBuildCount(comp, cat);
    const name = escapeHtml(cat.name || "Untitled");
    const iconHtml = cat.icon
      ? `<img class="comp-cat-chip__icon" src="${escapeHtml(cat.icon)}" alt="" draggable="false" />`
      : "";
    return `
      <div class="comp-cat-chip" data-category-id="${escapeHtml(cat.id)}"
           title="Drag onto a line to add its icon · click to edit">
        ${iconHtml}
        <span class="comp-cat-chip__name">${name}</span>
        <span class="comp-cat-chip__count axi-badge-count">${count}</span>
      </div>
    `;
  }).join("");

  return `
    <div class="comp-cat-row">
      <span class="comp-cat-row__label">Tags</span>
      <div class="comp-cat-list">${chips}</div>
      <button type="button" class="comp-cat-add axi-btn axi-btn--dashed" data-action="cat-add" title="New tag">+ Tag</button>
    </div>
  `;
}

// ─── Add Build Picker Modal ──────────────────────────────────────────────────

/**
 * Everything the picker knows about a build, resolved once per row.
 *
 * The picker used to show a name, a stat package and a comp count, which is not
 * enough to tell two "Celestial Firebrand"s apart -- you could not see which
 * folder a build came from or whether picking it would pull a personal build
 * into a team's comp.
 */
function _pickerRowInfo(build) {
  const team = teamRootFor(build.folderId);
  const comps = compsContainingBuild(build.id);
  return {
    team,
    comps,
    folderPath: folderPathText(build.folderId),
    elite: getEliteSpecName(build) || build.profession || "",
    gear: resolveStatPackage(build),
    rune: getRuneName(build) || "",
    gameMode: (build.gameMode || "").toUpperCase(),
  };
}

/**
 * The picker silently drops builds on two rules -- game mode and, for a shared
 * comp, folder. An empty list that does not say which rule emptied it reads as
 * "you have no builds".
 */
function _emptyPickerReason(comp, teamRoot) {
  const clauses = [];
  if (comp.gameMode) clauses.push(`set to ${String(comp.gameMode).toUpperCase()}`);
  if (teamRoot) clauses.push(`in ${teamRoot.name}`);
  if (!clauses.length) return "No builds available to add — everything is already in this comp.";
  return `No builds available to add. This comp only accepts builds ${clauses.join(" and ")}.`;
}

/** The same two rules, stated up front so a short list makes sense. */
function _pickerScopeNote(comp, teamRoot, count) {
  const clauses = [];
  if (comp.gameMode) clauses.push(`<b>${escapeHtml(String(comp.gameMode).toUpperCase())}</b> builds`);
  if (teamRoot) clauses.push(`builds shared with <b>${escapeHtml(teamRoot.name)}</b>`);
  const scope = clauses.length ? `Showing ${clauses.join(" · ")}` : "Showing every build not already in this comp";
  return `${scope} — ${count} available`;
}

export function openAddBuildModal(comp) {
  // Remove any existing modal
  document.querySelector(".comp-picker-overlay")?.remove();

  const overlay = document.createElement("div");
  overlay.className = "comp-picker-overlay";

  // Available builds: those not already in this comp
  const currentBuildIds = new Set(comp.buildIds || []);
  // A shared comp used to admit only builds whose folderId matched its own
  // exactly, which locked out every sub-folder of the same team: a comp in the
  // team root could not reference a build in <root>/Zerg even though the two
  // sync to the same team and teammates resolve both. The constraint that
  // actually matters is the team, not the folder.
  const compTeamRoot = teamRootFor(comp.folderId);
  const available = state.builds.filter((b) => {
    if (currentBuildIds.has(b.id)) return false;
    if (comp.gameMode && b.gameMode !== comp.gameMode) return false;
    if (compTeamRoot && teamRootFor(b.folderId)?.id !== compTeamRoot.id) return false;
    return true;
  });

  // Smart folders are how people group their builds, so a folder's name is
  // what they type. Evaluated once here rather than per keystroke. A built-in
  // with no conditions (Main Repository) matches every build, so its name
  // would turn a search for "main" into "everything" -- it is left out.
  const smartFolders = listSmartFolders().filter(
    (sf) => !(sf.builtin && !(sf.rule?.children || []).length)
  );
  const ctx = ruleContext();
  const smartFolderNames = new Map(
    available.map((b) => [
      b.id,
      smartFolders.filter((sf) => matchesSmartFolder(sf, b, ctx)).map((sf) => sf.name || ""),
    ])
  );

  const selected = new Set();
  let searchTerm = "";

  function renderModalList() {
    const filtered = available.filter((b) => {
      if (!searchTerm) return true;
      const s = searchTerm.toLowerCase();
      const info = _pickerRowInfo(b);
      // Searchable by everything the row shows -- picking the right build often
      // means going by its folder or its gear, not its name.
      return [
        b.title || "",
        b.profession || "",
        info.elite,
        info.folderPath,
        info.gear,
        info.rune,
        info.team?.name || "",
        ...(b.tags || []),
        ...(smartFolderNames.get(b.id) || []),
      ]
        .join(" ")
        .toLowerCase()
        .includes(s);
    });

    const rows = filtered.map((b) => {
      const info = _pickerRowInfo(b);
      const checked = selected.has(b.id) ? "checked" : "";

      const badges = [];
      if (info.team) {
        badges.push(
          `<span class="comp-picker-row__badge comp-picker-row__badge--shared axi-chip axi-chip--meta"` +
          ` title="Shared with ${escapeHtml(info.team.name)} (${escapeHtml(info.team.role || "member")})">` +
          `${shareIcon}${escapeHtml(info.team.name)}</span>`
        );
      }
      if (info.comps.length > 0) {
        const names = info.comps.map((c) => c.name || "Untitled").join(", ");
        badges.push(
          `<span class="comp-picker-row__badge comp-picker-row__badge--comps axi-chip"` +
          ` title="Already in: ${escapeHtml(names)}">` +
          `${info.comps.length} comp${info.comps.length === 1 ? "" : "s"}</span>`
        );
      }

      // Second line: where it lives, then what it is. Blank entries drop out
      // rather than leaving stray separators.
      const meta = [
        `<span class="comp-picker-row__where">${escapeHtml(info.folderPath || "Library root")}</span>`,
        info.elite ? `<span>${escapeHtml(info.elite)}</span>` : "",
        info.gear ? `<span>${escapeHtml(info.gear)}</span>` : "",
        info.rune ? `<span>${escapeHtml(info.rune)}</span>` : "",
        info.gameMode ? `<span>${escapeHtml(info.gameMode)}</span>` : "",
      ].filter(Boolean).join('<span class="comp-picker-row__dot">·</span>');

      return `
        <label class="comp-picker-row" data-build-id="${escapeHtml(b.id)}">
          <input type="checkbox" class="comp-picker-row__checkbox" value="${escapeHtml(b.id)}" ${checked} />
          <span class="comp-picker-row__icon">${getSpecIcon(b)}</span>
          <span class="comp-picker-row__main">
            <span class="comp-picker-row__title">
              <span class="comp-picker-row__name">${escapeHtml(getDisplayName(b))}</span>
              ${badges.join("")}
            </span>
            <span class="comp-picker-row__meta">${meta}</span>
          </span>
        </label>
      `;
    }).join("");

    if (rows) return rows;
    // The comp's rules only explain an empty list when there was nothing to
    // search; otherwise it is the search that came up empty.
    const reason = searchTerm && available.length
      ? `No builds match “${searchTerm}”.`
      : _emptyPickerReason(comp, compTeamRoot);
    return `<p class="comp-picker-empty">${escapeHtml(reason)}</p>`;
  }

  function render() {
    overlay.innerHTML = `
      <div class="comp-picker-modal axi-panel">
        <div class="comp-picker-modal__header">
          <span class="comp-picker-modal__title">Add Builds to Comp</span>
          <input type="text" class="comp-picker-modal__search axi-input" placeholder="Search name, folder, gear, team..."
                 value="${escapeHtml(searchTerm)}" />
        </div>
        <div class="comp-picker-modal__scope">${_pickerScopeNote(comp, compTeamRoot, available.length)}</div>
        <div class="comp-picker-modal__list">
          ${renderModalList()}
        </div>
        <div class="comp-picker-modal__footer">
          <button type="button" class="comp-picker-modal__btn comp-picker-modal__btn--cancel axi-btn axi-btn--ghost"
                  data-action="picker-cancel">Cancel</button>
          <button type="button" class="comp-picker-modal__btn comp-picker-modal__btn--add axi-btn axi-btn--primary"
                  data-action="picker-add" ${selected.size === 0 ? "disabled" : ""}>
            Add Selected (${selected.size})
          </button>
        </div>
      </div>
    `;

    // Bind modal events
    const searchInput = overlay.querySelector(".comp-picker-modal__search");
    searchInput?.addEventListener("input", (e) => {
      searchTerm = e.target.value;
      render();
      // Restore focus and cursor position
      const newInput = overlay.querySelector(".comp-picker-modal__search");
      if (newInput) {
        newInput.focus();
        newInput.selectionStart = newInput.selectionEnd = e.target.selectionStart;
      }
    });

    overlay.querySelectorAll(".comp-picker-row__checkbox").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) {
          selected.add(cb.value);
        } else {
          selected.delete(cb.value);
        }
        // Update footer button text without full re-render
        const addBtn = overlay.querySelector("[data-action='picker-add']");
        if (addBtn) {
          addBtn.textContent = `Add Selected (${selected.size})`;
          addBtn.disabled = selected.size === 0;
        }
      });
    });

    overlay.querySelector("[data-action='picker-cancel']")?.addEventListener("click", () => {
      overlay.remove();
    });

    overlay.querySelector("[data-action='picker-add']")?.addEventListener("click", async () => {
      if (selected.size === 0) return;
      // Add this comp to each selected build's compIds
      for (const buildId of selected) {
        const build = state.builds.find((b) => b.id === buildId);
        if (build) {
          const newCompIds = [...new Set([...(build.compIds || []), comp.id])];
          await window.desktopApi.saveBuild({ ...build, compIds: newCompIds });
        }
      }
      // Add to comp's buildIds and lock gameMode if not already set
      comp.buildIds = [...new Set([...(comp.buildIds || []), ...selected])];
      if (!comp.gameMode) {
        const firstSelectedBuild = state.builds.find((b) => selected.has(b.id));
        comp.gameMode = firstSelectedBuild?.gameMode || null;
      }
      await saveAndSync(comp);
      state.builds = await window.desktopApi.listBuilds();
      overlay.remove();
      _callbacks.onRerender?.();
    });
  }

  render();

  // Close on overlay background click
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
}

// ─── Category Editor Modal ────────────────────────────────────────────────────

function openCategoryModal(comp, categoryId) {
  document.querySelector(".comp-picker-overlay")?.remove();

  const existing = categoryId
    ? (comp.categories || []).find((c) => c.id === categoryId)
    : null;
  const isEdit = !!existing;

  const overlay = document.createElement("div");
  overlay.className = "comp-picker-overlay";

  let name = existing?.name || "";
  let icon = existing?.icon || "";
  const selected = new Set(existing?.buildIds || []);

  // Only the comp's own builds can belong to a category.
  const compBuildIds = new Set(comp.buildIds || []);
  const compBuilds = state.builds.filter((b) => compBuildIds.has(b.id));

  function renderRows() {
    if (compBuilds.length === 0) {
      return '<p class="comp-picker-empty">Add builds to the comp first</p>';
    }
    return compBuilds.map((b) => {
      const icon = getSpecIcon(b);
      const checked = selected.has(b.id) ? "checked" : "";
      const displayName = escapeHtml(getDisplayName(b));
      const gear = escapeHtml(resolveStatPackage(b));
      return `
        <label class="comp-picker-row" data-build-id="${escapeHtml(b.id)}">
          <input type="checkbox" class="comp-picker-row__checkbox" value="${escapeHtml(b.id)}" ${checked} />
          <span class="comp-picker-row__icon">${icon}</span>
          <span class="comp-picker-row__name">${displayName}</span>
          <span class="comp-picker-row__prof">${gear}</span>
        </label>
      `;
    }).join("");
  }

  function renderIconGrid() {
    const isCustom = icon && !COMP_TAG_ICONS.some((opt) => opt.url === icon);
    const noneSel = !icon ? "true" : "false";
    const options = COMP_TAG_ICONS.map((opt) => {
      const active = opt.url === icon ? "true" : "false";
      return `<button type="button" class="comp-cat-icon-opt axi-pill" aria-pressed="${active}" data-icon-url="${escapeHtml(opt.url)}" title="${escapeHtml(opt.name)}">
        <img src="${escapeHtml(opt.url)}" alt="${escapeHtml(opt.name)}" draggable="false" />
      </button>`;
    }).join("");
    return `
      <div class="comp-cat-icon-label">Icon</div>
      <div class="comp-cat-icon-grid">
        <button type="button" class="comp-cat-icon-opt comp-cat-icon-opt--none axi-pill" aria-pressed="${noneSel}" data-icon-url="" title="No icon">∅</button>
        ${options}
      </div>
      <input type="text" class="comp-cat-icon-custom axi-input" placeholder="…or paste a custom image URL"
             value="${isCustom ? escapeHtml(icon) : ""}" />
    `;
  }

  function render() {
    overlay.innerHTML = `
      <div class="comp-picker-modal axi-panel">
        <div class="comp-picker-modal__header">
          <span class="comp-picker-modal__title">${isEdit ? "Edit Tag" : "New Tag"}</span>
          <input type="text" class="comp-picker-modal__search comp-cat-name-input axi-input"
                 placeholder="Tag name (e.g. DPS, Heals)" value="${escapeHtml(name)}" maxlength="60" />
        </div>
        <div class="comp-cat-icon-picker">
          ${renderIconGrid()}
        </div>
        <div class="comp-picker-modal__list">
          ${renderRows()}
        </div>
        <div class="comp-picker-modal__footer">
          ${isEdit ? `<button type="button" class="comp-picker-modal__btn comp-picker-modal__btn--delete axi-btn axi-btn--ghost" data-action="cat-delete">Delete</button>` : ""}
          <span class="comp-cat-modal__spacer"></span>
          <button type="button" class="comp-picker-modal__btn comp-picker-modal__btn--cancel axi-btn axi-btn--ghost" data-action="cat-cancel">Cancel</button>
          <button type="button" class="comp-picker-modal__btn comp-picker-modal__btn--add axi-btn axi-btn--primary" data-action="cat-save">Save</button>
        </div>
      </div>
    `;

    const nameInput = overlay.querySelector(".comp-cat-name-input");
    nameInput?.addEventListener("input", (e) => { name = e.target.value; });

    // Icon grid: pick a built-in emoji (re-render to move the highlight)
    overlay.querySelectorAll(".comp-cat-icon-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        icon = btn.dataset.iconUrl || "";
        render();
      });
    });

    // Custom URL overrides the grid selection
    const customInput = overlay.querySelector(".comp-cat-icon-custom");
    customInput?.addEventListener("input", (e) => {
      icon = e.target.value.trim();
      // Update grid highlight without stealing focus from the URL field
      overlay.querySelectorAll(".comp-cat-icon-opt").forEach((b) => {
        b.setAttribute("aria-pressed", (b.dataset.iconUrl || "") === icon ? "true" : "false");
      });
    });

    overlay.querySelectorAll(".comp-picker-row__checkbox").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) selected.add(cb.value);
        else selected.delete(cb.value);
      });
    });

    overlay.querySelector("[data-action='cat-cancel']")?.addEventListener("click", () => overlay.remove());

    overlay.querySelector("[data-action='cat-delete']")?.addEventListener("click", async () => {
      comp.categories = (comp.categories || []).filter((c) => c.id !== categoryId);
      // Drop any line slots that referenced the deleted tag
      const token = makeTagSlot(categoryId);
      for (const line of (comp.partyLines || [])) {
        line.slots = (line.slots || []).filter((id) => id !== token);
      }
      await saveAndSync(comp);
      overlay.remove();
      _callbacks.onRerender?.();
    });

    overlay.querySelector("[data-action='cat-save']")?.addEventListener("click", async () => {
      const trimmed = name.trim();
      if (!trimmed) {
        nameInput?.focus();
        nameInput?.classList.add("comp-cat-name-input--error");
        return;
      }
      const buildIds = compBuilds.filter((b) => selected.has(b.id)).map((b) => b.id);
      if (!Array.isArray(comp.categories)) comp.categories = [];
      if (isEdit) {
        existing.name = trimmed;
        existing.icon = icon;
        existing.buildIds = buildIds;
      } else {
        comp.categories.push({ id: crypto.randomUUID(), name: trimmed, icon, buildIds });
      }
      await saveAndSync(comp);
      overlay.remove();
      _callbacks.onRerender?.();
    });
  }

  render();

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
  overlay.querySelector(".comp-cat-name-input")?.focus();
}

// ─── Category Hover Card ──────────────────────────────────────────────────────

let _catHoverTimer = null;
let _activeCatHoverCard = null;

function closeCategoryHoverCard() {
  if (_catHoverTimer) { clearTimeout(_catHoverTimer); _catHoverTimer = null; }
  if (_activeCatHoverCard) { _activeCatHoverCard.remove(); _activeCatHoverCard = null; }
}

function showCategoryHoverCard(chipEl, comp, category) {
  closeCategoryHoverCard();
  const inComp = new Set(comp.buildIds || []);
  const builds = (category.buildIds || [])
    .filter((id) => inComp.has(id))
    .map((id) => state.builds.find((b) => b.id === id))
    .filter(Boolean);

  const card = document.createElement("div");
  card.className = "comp-cat-hover-card axi-picker__pop axi-picker__pop--fixed";
  const rows = builds.length
    ? builds.map((b) => {
        return `<div class="comp-cat-hover__row" style="${escapeHtml(professionSeriesStyle(b.profession))}">
          <span class="comp-cat-hover__icon">${getSpecIcon(b)}</span>
          <span class="comp-cat-hover__name">${escapeHtml(getDisplayName(b))}</span>
        </div>`;
      }).join("")
    : `<div class="comp-cat-hover__empty">No builds in this tag</div>`;
  card.innerHTML = `
    <div class="comp-cat-hover__title">${escapeHtml(category.name || "Untitled")}</div>
    ${rows}
  `;
  document.body.appendChild(card);

  const rect = chipEl.getBoundingClientRect();
  card.style.left = `${rect.left}px`;
  card.style.top = `${rect.bottom + 6}px`;
  // Keep within viewport horizontally
  const cardRect = card.getBoundingClientRect();
  if (cardRect.right > window.innerWidth - 8) {
    card.style.left = `${Math.max(8, window.innerWidth - cardRect.width - 8)}px`;
  }
  _activeCatHoverCard = card;
}

// ─── Event binding ────────────────────────────────────────────────────────────

function bindDetailEvents(container, comp) {
  // Back button
  container.querySelector("[data-action='back']")?.addEventListener("click", () => {
    state.compPage = "list";
    state.activeComp = null;
    state.compPrefs.detailTab = "comp";
    _callbacks.onRerender?.();
  });

  // ── Tags ───────────────────────────────────────────────────────────────────
  container.querySelector("[data-action='edit-tags']")?.addEventListener("click", (e) => {
    openCompTagPopover(e.currentTarget, {
      ids: [comp.id],
      onAddTags: (ids, tags) => _callbacks.onAddTags?.(ids, tags),
      onRemoveTags: (ids, tags) => _callbacks.onRemoveTags?.(ids, tags),
    });
  });
  container.querySelectorAll("[data-action='remove-tag']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      _callbacks.onRemoveTags?.([comp.id], [btn.dataset.tag]);
    });
  });

  // ── Name field ─────────────────────────────────────────────────────────────
  // A live input in the toolbar panel, so renaming is typing rather than a
  // click-to-swap. Commit on blur and on Enter; Escape puts the stored name
  // back rather than re-rendering the whole view, which would cost the user
  // their scroll position for a cancelled edit.
  const nameInput = container.querySelector("input[data-action='edit-name']");
  if (nameInput) {
    const commitRename = async () => {
      const newName = nameInput.value.trim() || "Untitled Comp";
      if (newName === comp.name) return;
      comp.name = newName;
      nameInput.value = newName;
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    };

    nameInput.addEventListener("blur", () => commitRename());
    nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        nameInput.blur();
      } else if (e.key === "Escape") {
        e.preventDefault();
        nameInput.value = comp.name || "";
        nameInput.blur();
      }
    });
  }

  // ── Active ────────────────────────────────────────────────────────────────
  container.querySelector("[data-action='toggle-active']")?.addEventListener("click", (e) => {
    _onToggleActive(e.currentTarget);
  });

  // ── Copy link ──────────────────────────────────────────────────────────────
  // renderer.js runs the action (axi:publish-action), with the app-level deps.
  container.querySelector("#compPublishBtn")?.addEventListener("click", (e) => {
    const action = e.currentTarget.dataset.action;
    const owner = queueItemFor(state.publishQueue, "comp", comp.id)?.owner || state.activeComp?.publishedOwner || "";
    window.dispatchEvent(new CustomEvent("axi:publish-action", { detail: { action, kind: "comp", id: comp.id, owner } }));
  });
  renderCompPublishButton();

  // ── Share dropdown ──────────────────────────────────────────────────────────
  const shareDropdown = container.querySelector(".comp-share-dropdown");
  const shareTrigger = container.querySelector("[data-action='share-toggle']");
  if (shareDropdown && shareTrigger) {
    shareTrigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const isOpen = shareDropdown.classList.toggle("comp-share-dropdown--open");
      if (isOpen) {
        setTimeout(() => {
          const close = () => {
            shareDropdown.classList.remove("comp-share-dropdown--open");
            document.removeEventListener("click", close);
          };
          document.addEventListener("click", close);
        }, 0);
      }
    });

    // Flash an item as "Copied!" briefly
    function flashItem(item, orig) {
      item.innerHTML = `${checkIcon} Copied!`;
      item.classList.add("comp-share-dropdown__item--copied");
      setTimeout(() => {
        item.innerHTML = orig;
        item.classList.remove("comp-share-dropdown__item--copied");
      }, 1500);
    }

    // AxiCode
    const axiBtn = shareDropdown.querySelector("[data-action='copy-share-code']");
    const axiBtnDefault = axiBtn?.innerHTML;
    axiBtn?.addEventListener("click", async () => {
      if (axiBtn.classList.contains("comp-share-dropdown__item--copied")) return;
      try {
        const code = await window.desktopApi.encodeCompShareCode(comp.id);
        await window.desktopApi.writeClipboardText(code);
        flashItem(axiBtn, axiBtnDefault);
      } catch {
        axiBtn.innerHTML = "Failed";
        axiBtn.classList.add("comp-share-dropdown__item--error");
        setTimeout(() => {
          axiBtn.innerHTML = axiBtnDefault;
          axiBtn.classList.remove("comp-share-dropdown__item--error");
        }, 1500);
      }
    });

    // Discord Embed
    const embedBtn = shareDropdown.querySelector("[data-action='share-discord']");
    const embedBtnDefault = embedBtn?.innerHTML;
    embedBtn?.addEventListener("click", async () => {
      const webhooks = await window.desktopApi.listCompWebhooks();
      if (!webhooks || !webhooks.length) {
        showDiscordStatus("Add a Discord webhook in Settings first", true);
        return;
      }

      let webhookIds;
      if (webhooks.length === 1) {
        webhookIds = [webhooks[0].id];
      } else {
        webhookIds = await pickWebhooks(webhooks);
        if (!webhookIds) return; // cancelled
      }

      embedBtn.disabled = true;
      embedBtn.dataset.busy = "1";
      embedBtn.innerHTML = "Sharing...";
      try {
        const result = await window.desktopApi.shareCompToDiscord(comp.id, webhookIds);
        if (result.success) {
          const failed = (result.results || []).filter((r) => !r.success);
          flashItem(embedBtn, embedBtnDefault);
          showDiscordStatus(failed.length
            ? `Shared, but ${failed.length} failed: ${failed.map((r) => r.name).join(", ")}`
            : "Shared to Discord!", failed.length > 0);
        } else {
          const msg = (result.results && result.results.length)
            ? result.results.map((r) => `${r.name}: ${r.error}`).join("; ")
            : (result.error || "Failed to share");
          showDiscordStatus(msg, true);
          embedBtn.innerHTML = embedBtnDefault;
        }
      } catch (err) {
        showDiscordStatus(err.message || "Failed to share", true);
        embedBtn.innerHTML = embedBtnDefault;
      } finally {
        delete embedBtn.dataset.busy;
        embedBtn.disabled = false;
        renderCompShareGates();
      }
    });

    // Discord Plaintext
    const plainBtn = shareDropdown.querySelector("[data-action='copy-plaintext']");
    const plainBtnDefault = plainBtn?.innerHTML;
    plainBtn?.addEventListener("click", async () => {
      if (plainBtn.classList.contains("comp-share-dropdown__item--copied")) return;
      try {
        const text = await window.desktopApi.generateCompPlaintext(comp.id);
        await window.desktopApi.writeClipboardText(text);
        flashItem(plainBtn, plainBtnDefault);
      } catch {
        plainBtn.innerHTML = "Failed";
        plainBtn.classList.add("comp-share-dropdown__item--error");
        setTimeout(() => {
          plainBtn.innerHTML = plainBtnDefault;
          plainBtn.classList.remove("comp-share-dropdown__item--error");
        }, 1500);
      }
    });

    // Published Link
    const pubLinkBtn = shareDropdown.querySelector("[data-action='copy-published-link']");
    const pubLinkBtnDefault = pubLinkBtn?.innerHTML;
    pubLinkBtn?.addEventListener("click", async () => {
      if (pubLinkBtn.disabled || pubLinkBtn.classList.contains("comp-share-dropdown__item--copied")) return;
      try {
        const url = await window.desktopApi.getCompPublishedUrl(comp.id);
        if (!url) return;
        await window.desktopApi.writeClipboardText(url);
        flashItem(pubLinkBtn, pubLinkBtnDefault);
        showToast("Link copied!");
      } catch {
        pubLinkBtn.innerHTML = "Failed";
        pubLinkBtn.classList.add("comp-share-dropdown__item--error");
        setTimeout(() => {
          pubLinkBtn.innerHTML = pubLinkBtnDefault;
          pubLinkBtn.classList.remove("comp-share-dropdown__item--error");
        }, 1500);
      }
    });
  }

  // ── Tabs ───────────────────────────────────────────────────────────────────
  container.querySelectorAll("[data-comp-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.compTab;
      if (state.compPrefs.detailTab === tab) return;
      state.compPrefs.detailTab = tab;
      _callbacks.onRerender?.();
    });
  });

  // Add line
  container.querySelector("[data-action='add-line']")?.addEventListener("click", async () => {
    if (getTotalFilledSlots(comp) >= 50) return;
    const newLine = { id: crypto.randomUUID(), capacity: 5, slots: [] };
    comp.partyLines = [...(comp.partyLines || []), newLine];
    await saveAndSync(comp);
    _callbacks.onRerender?.();
  });

  // Remove line
  container.querySelectorAll("[data-action='remove-line']").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const lineId = btn.dataset.lineId;
      comp.partyLines = (comp.partyLines || []).filter((pl) => pl.id !== lineId);
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    });
  });

  // Duplicate line
  container.querySelectorAll("[data-action='duplicate-line']").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const lineId = btn.dataset.lineId;
      const source = (comp.partyLines || []).find((pl) => pl.id === lineId);
      if (!source) return;
      if (getTotalFilledSlots(comp) + (source.slots || []).length > 50) return;

      const clone = {
        id: crypto.randomUUID(),
        capacity: source.capacity,
        slots: [...source.slots],
      };

      const idx = comp.partyLines.indexOf(source);
      comp.partyLines = [
        ...comp.partyLines.slice(0, idx + 1),
        clone,
        ...comp.partyLines.slice(idx + 1),
      ];
      await saveAndSync(comp);
      _callbacks.onRerender?.();
    });
  });

  // ── Filled slot click → open build ─────────────────────────────────────────
  container.querySelectorAll("[data-action='click-filled-slot']").forEach((slot) => {
    const tagCategoryId = slot.dataset.tagSlot || null;

    // Hover → show delayed card (build details, or the tag's build options)
    slot.addEventListener("mouseenter", () => {
      if (tagCategoryId) {
        const category = (comp.categories || []).find((c) => c.id === tagCategoryId);
        if (!category) return;
        _catHoverTimer = setTimeout(() => showCategoryHoverCard(slot, comp, category), 400);
        return;
      }
      const build = resolveBuild(slot.dataset.buildId);
      if (!build) return;
      _hoverTimer = setTimeout(() => showSlotHoverCard(slot, build), 600);
    });
    slot.addEventListener("mouseleave", () => {
      closeHoverCard();
      closeCategoryHoverCard();
    });

    // Left click → open the build (or edit the tag) in place
    slot.addEventListener("click", (e) => {
      closeHoverCard();
      closeCategoryHoverCard();
      e.stopPropagation();
      if (tagCategoryId) {
        openCategoryModal(comp, tagCategoryId);
        return;
      }
      const buildId = slot.dataset.buildId;
      const build = buildId ? resolveBuild(buildId) : null;
      if (build) {
        _callbacks.onOpenBuild?.(build);
      }
    });

    // Right click → context menu
    slot.addEventListener("contextmenu", (e) => {
      closeHoverCard();
      e.preventDefault();
      e.stopPropagation();
      const lineId = slot.dataset.lineId;
      const slotIdx = parseInt(slot.dataset.slotIdx, 10);
      showSlotContextMenu(e.clientX, e.clientY, comp, lineId, slotIdx);
    });
  });

  // ── Boon coverage collapse toggle ──────────────────────────────────────────
  container.querySelector("[data-action='toggle-boon-coverage']")?.addEventListener("click", () => {
    closePartyCoverageExpand();
    state.compPrefs.boonCoverageCollapsed = !state.compPrefs.boonCoverageCollapsed;
    const collapsed = state.compPrefs.boonCoverageCollapsed;
    const bodyEl = container.querySelector("#comp-boon-coverage-body");
    if (bodyEl) bodyEl.classList.toggle("comp-boon-cov__body--hidden", collapsed);
    const chevronEl = container.querySelector(".comp-boon-cov__chevron");
    if (chevronEl) chevronEl.textContent = collapsed ? "▸" : "▾";
  });

  // ── Build Pool Events ──────────────────────────────────────────────────────

  bindPoolEvents(container, comp);
}

function bindPoolEvents(container, comp) {
  // Pool search
  container.querySelector("[data-action='pool-search']")?.addEventListener("input", (e) => {
    state.compPoolSearch = e.target.value;
    const cursorPos = e.target.selectionStart;
    // Re-render just the pool panel
    const poolPanel = container.querySelector(".comp-detail__pool-panel");
    if (poolPanel) {
      poolPanel.innerHTML = renderBuildPool(comp);
      // Re-bind pool events after re-render
      bindPoolEvents(container, comp);
      // Restore focus to the search input
      const newInput = container.querySelector("[data-action='pool-search']");
      if (newInput) {
        newInput.focus();
        newInput.selectionStart = newInput.selectionEnd = cursorPos;
      }
    }
  });

  // Pool add button
  container.querySelector("[data-action='pool-add']")?.addEventListener("click", () => {
    openAddBuildModal(comp);
  });

  // ── Build sources ──────────────────────────────────────────────────────────
  container.querySelector("[data-action='pool-sources']")?.addEventListener("click", () => {
    showCompSourcesModal(comp);
  });

  // A folder chip sits inside a mini card that is itself clickable and
  // draggable, so it has to claim the click before the card sees it.
  container.querySelectorAll("[data-src-build]").forEach((chip) => {
    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      const build = state.builds.find((b) => b.id === chip.dataset.srcBuild);
      if (build) showBuildSourcesModal(build, comp);
    });
    chip.addEventListener("mousedown", (e) => e.stopPropagation());
  });

  // New-tag button
  container.querySelector("[data-action='cat-add']")?.addEventListener("click", () => {
    openCategoryModal(comp, null);
  });

  // Tag chips: click to edit, hover to preview the builds they hold.
  container.querySelectorAll(".comp-cat-chip").forEach((chip) => {
    const categoryId = chip.dataset.categoryId;
    chip.addEventListener("click", () => {
      // SortableJS suppresses the click that follows a real drag, so a click here
      // is a genuine click → open the editor.
      closeCategoryHoverCard();
      openCategoryModal(comp, categoryId);
    });
    chip.addEventListener("mouseenter", () => {
      const category = (comp.categories || []).find((c) => c.id === categoryId);
      if (!category) return;
      closeCategoryHoverCard();
      _catHoverTimer = setTimeout(() => showCategoryHoverCard(chip, comp, category), 350);
    });
    chip.addEventListener("mouseleave", closeCategoryHoverCard);
  });

  // Pool card open buttons
  container.querySelectorAll("[data-action='pool-open']").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const buildId = btn.dataset.buildId;
      const build = buildId ? state.builds.find((b) => b.id === buildId) : null;
      if (build) _callbacks.onOpenBuild?.(build);
    });
  });

  // Pool card remove buttons
  container.querySelectorAll("[data-action='pool-remove']").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const buildId = btn.dataset.buildId;
      if (!buildId) return;

      // Remove this comp from the build's compIds
      const build = state.builds.find((b) => b.id === buildId);
      if (build) {
        const newCompIds = (build.compIds || []).filter((id) => id !== comp.id);
        await window.desktopApi.saveBuild({ ...build, compIds: newCompIds });
      }

      // Remove from buildIds, party line slots, and any category membership
      comp.buildIds = (comp.buildIds || []).filter((id) => id !== buildId);
      for (const line of (comp.partyLines || [])) {
        line.slots = (line.slots || []).filter((id) => id !== buildId);
      }
      for (const cat of (comp.categories || [])) {
        cat.buildIds = (cat.buildIds || []).filter((id) => id !== buildId);
      }

      await saveAndSync(comp);
      state.builds = await window.desktopApi.listBuilds();
      _callbacks.onRerender?.();
    });
  });

  // Pool card color picker dropdown
  container.querySelectorAll("[data-action='color-picker']").forEach((picker) => {
    picker.addEventListener("click", (e) => {
      e.stopPropagation();
      // Close any existing dropdown
      document.querySelectorAll(".mini-card__color-menu").forEach((m) => m.remove());
      const buildId = picker.dataset.buildId;
      const current = picker.dataset.current || "normal";
      // The same two role markers the slot box's own outline reads from
      // professions.js — one home for the palette, per Global Constraint 6.
      const choices = [
        // The swatch is a dot inside a menu, not a raised thing, so its edge is
        // the rule weight (--axi-border-hairline) rather than a form step — and
        // a literal 1px would be a fourth weight besides.
        { value: "normal", label: "Default", dot: "transparent", border: "var(--axi-border-hairline) solid var(--axi-rule)" },
        { value: "red", label: "Condi", dot: SLOT_ROLES.red, border: "none" },
        { value: "blue", label: "Heal", dot: SLOT_ROLES.blue, border: "none" },
      ];
      const menu = document.createElement("div");
      menu.className = "mini-card__color-menu";
      for (const ch of choices) {
        const opt = document.createElement("div");
        opt.className = `mini-card__color-option${ch.value === current ? " mini-card__color-option--active" : ""}`;
        opt.innerHTML = `<span class="mini-card__color-dot" style="background:${ch.dot};border:${ch.border}"></span>${ch.label}`;
        opt.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          menu.remove();
          if (ch.value === current) return;
          if (!comp.buildColors) comp.buildColors = {};
          if (ch.value === "normal") {
            delete comp.buildColors[buildId];
          } else {
            comp.buildColors[buildId] = ch.value;
          }
          await saveAndSync(comp);
          _callbacks.onRerender?.();
        });
        menu.appendChild(opt);
      }
      picker.appendChild(menu);
      const onDocClick = () => { menu.remove(); document.removeEventListener("click", onDocClick, true); };
      setTimeout(() => document.addEventListener("click", onDocClick, true), 0);
    });
  });
}
