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

module.exports = { factsForMode, traitedFactsForMode };
