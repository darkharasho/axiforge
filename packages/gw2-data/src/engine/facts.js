"use strict";

/**
 * Pick the fact list that applies to a game mode.
 *
 * The wiki pipeline splits mode-specific facts out of the API's single `facts`
 * list: `facts` holds the PvE values, `wvwFacts` / `pvpFacts` hold the
 * competitive splits (see packages/gw2-data/src/wiki/resolver.js). An entity
 * with no split simply has no per-mode arrays.
 *
 * An *empty* per-mode array is meaningful — it means every fact on the page is
 * tagged for other modes, e.g. Feverish Pulse's alacrity is PvE-only — so it is
 * returned as-is rather than falling back to PvE. The catalog only records the
 * per-mode arrays when the wiki actually parsed fact templates, so an empty
 * array never stands for "the wiki told us nothing".
 *
 * @param {Object} entity - Skill, trait or relic with `facts` and optional mode splits
 * @param {string} [gameMode] - "pve" | "wvw" | "pvp"
 * @returns {Object[]}
 */
function factsForMode(entity, gameMode) {
  if (!entity) return [];
  if (gameMode === "wvw" && Array.isArray(entity.wvwFacts)) return entity.wvwFacts;
  if (gameMode === "pvp" && Array.isArray(entity.pvpFacts)) return entity.pvpFacts;
  return entity.facts || [];
}

function _statusKey(fact) {
  return typeof fact?.status === "string" ? fact.status.trim().toLowerCase() : "";
}

function _hasModeSplit(entity) {
  return Array.isArray(entity?.wvwFacts) || Array.isArray(entity?.pvpFacts);
}

/**
 * Drop traited facts that the requiring trait's mode split rules out.
 *
 * The API's `traited_facts` on a skill carry every mode's variant with no mode
 * tag. Shadestep, for example, makes Grasping Shadows grant alacrity in PvE but
 * regeneration in WvW/PvP, and the skill's traited facts list both. The
 * requiring trait's wiki split is what says which mode gets which effect, so a
 * traited buff is dropped when the trait's facts mention that effect in some
 * mode but not in this one. Effects the trait's facts never mention, and traits
 * with no split, are kept as they are.
 *
 * @param {Object[]} traitedFacts - Entries with `requires_trait`
 * @param {Map<number,Object>|Object[]} traits - Trait objects (Map by id, or a list)
 * @param {string} [gameMode] - "pve" | "wvw" | "pvp"
 * @returns {Object[]}
 */
function traitedFactsForMode(traitedFacts, traits, gameMode) {
  if (!Array.isArray(traitedFacts) || traitedFacts.length === 0) return [];
  let traitById = traits;
  if (!(traits instanceof Map)) {
    traitById = new Map();
    for (const t of traits || []) if (t && t.id != null) traitById.set(Number(t.id), t);
  }
  const mode = gameMode === "wvw" || gameMode === "pvp" ? gameMode : "pve";
  return traitedFacts.filter((tf) => {
    const status = _statusKey(tf);
    if (!status) return true;
    const trait = traitById.get(Number(tf.requires_trait));
    if (!trait || !_hasModeSplit(trait)) return true;
    const inMode = factsForMode(trait, mode).some((f) => _statusKey(f) === status);
    if (inMode) return true;
    const anyMode = [trait.facts, trait.wvwFacts, trait.pvpFacts]
      .some((list) => Array.isArray(list) && list.some((f) => _statusKey(f) === status));
    return !anyMode;
  });
}

/**
 * Merge a skill's active traited facts into its base facts for one game mode.
 *
 * The API's traited facts are PvE data: `overrides` indexes the PvE fact list
 * and values are PvE-balanced. On PvE facts (`modeSplit` false) an entry with
 * `overrides` replaces that fact and one without is appended.
 *
 * A WvW/PvP fact list comes from the wiki in its own order, so the PvE indices
 * mean nothing there. Skipping traited facts outright hid every trait-added
 * boon on mode-split skills (Call of Valor's Resistance from Roaring Reveille,
 * Doubled Standards' Resolution on three banners). Instead a traited *buff* is
 * appended when the mode list does not already grant that effect; a buff the
 * mode list has keeps its mode value, and non-buff facts (PvE numbers) are
 * left out. So is a buff the skill's PvE list grants but its mode list lacks:
 * there the wiki split removed it for the mode. PvE-only trait effects
 * (Resplendent Weaponry's Alacrity on Dazzling Hammer, #269) are already
 * dropped by traitedFactsForMode. The duration comes from the requiring trait's facts for the mode
 * when they name that effect exactly once.
 *
 * @param {Object[]} baseFacts - Facts for the mode
 * @param {Object[]} traitedFacts - Already filtered by traitedFactsForMode
 * @param {Set<number>} activeTraitIds
 * @param {Object} [opts]
 * @param {boolean} [opts.modeSplit] - baseFacts is a WvW/PvP list, not PvE
 * @param {Object[]} [opts.pveFacts] - The entity's PvE facts (mode split only)
 * @param {Map<number,Object>} [opts.traitById]
 * @param {string} [opts.gameMode]
 * @returns {{ facts: Object[], appended: Set<Object> }} appended holds facts a
 *   trait added (not replaced); every merged fact carries `_traitedFact: true`.
 */
function mergeTraitedFacts(baseFacts, traitedFacts, activeTraitIds, opts = {}) {
  const base = Array.isArray(baseFacts) ? baseFacts : [];
  const appended = new Set();
  if (!Array.isArray(traitedFacts) || !traitedFacts.length || !activeTraitIds || !activeTraitIds.size) {
    return { facts: base, appended };
  }
  const { modeSplit = false, traitById = new Map(), gameMode = "pve", pveFacts = [] } = opts;
  const facts = [...base];
  const modeStatuses = new Set(base.map(_statusKey).filter(Boolean));
  const pveStatuses = new Set((pveFacts || []).map(_statusKey).filter(Boolean));
  for (const tf of traitedFacts) {
    const traitId = Number(tf.requires_trait);
    if (!activeTraitIds.has(traitId)) continue;
    const { requires_trait: _r, overrides, ...factData } = tf;
    factData._traitedFact = true;
    const hasIndex = overrides !== undefined && overrides !== null;
    if (!modeSplit) {
      if (hasIndex) {
        if (overrides >= 0 && overrides < facts.length) facts[overrides] = factData;
      } else {
        facts.push(factData);
        appended.add(factData);
      }
      continue;
    }
    const status = _statusKey(factData);
    if (!status || modeStatuses.has(status) || pveStatuses.has(status)) continue;
    const trait = traitById.get(traitId);
    const same = trait ? factsForMode(trait, gameMode).filter((f) => _statusKey(f) === status) : [];
    if (same.length === 1 && same[0].duration != null) factData.duration = same[0].duration;
    facts.push(factData);
    appended.add(factData);
    modeStatuses.add(status);
  }
  return { facts, appended };
}

module.exports = { factsForMode, traitedFactsForMode, mergeTraitedFacts };
