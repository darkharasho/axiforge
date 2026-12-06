"use strict";

const { CONVERSION_TARGET_MAP } = require("./constants");
const { factsForMode } = require("./facts");

// ---------------------------------------------------------------------------
// Modifiers module — collects active trait IDs and classifies facts into
// typed modifier objects. Pure functions — no DOM, no renderer state.
// ---------------------------------------------------------------------------

/**
 * Collect all active trait IDs — major choices + minor (auto-selected) traits.
 *
 * @param {Object} ctx - Build context
 * @param {Array} ctx.specializations - Array of specialization objects
 * @param {Object} catalogs - Catalog data
 * @param {Object} catalogs.specializationById - Map<number, { minorTraits: number[] }>
 * @returns {Set<number>}
 */
function collectActiveTraitIds(ctx, catalogs) {
  const ids = new Set();
  if (!ctx || !Array.isArray(ctx.specializations)) return ids;

  for (const spec of ctx.specializations) {
    if (!spec) continue;

    // Collect major trait choices
    for (const id of Object.values(spec.majorChoices || {})) {
      const n = Number(id);
      if (n) ids.add(n);
    }

    // Collect minor traits from catalog
    const specId = Number(spec.specializationId || spec.id) || 0;
    const specData = (specId && catalogs?.specializationById)
      ? catalogs.specializationById.get(specId)
      : null;
    for (const minorId of specData?.minorTraits || []) {
      // minorTraits may be IDs (number) or enriched objects ({ id, name, ... })
      // depending on whether the source is the GW2 API catalog or a serialized build.
      const n = typeof minorId === "object" ? Number(minorId?.id) : Number(minorId);
      if (n) ids.add(n);
    }
  }

  return ids;
}

/**
 * Check whether a trait is fury-related: has a Buff(Fury) fact or is marked
 * with implicitFury in overrides.
 *
 * @param {Object} trait - Trait object with facts array
 * @param {number} traitId - The trait's ID
 * @param {Map} overrides - Overrides map (string key → object)
 * @returns {boolean}
 */
function isFuryTrait(trait, traitId, overrides) {
  const override = overrides?.get(`trait:${traitId}`);
  if (override?.implicitFury) return true;
  const hasFuryFact = trait.facts?.some((f) => f.type === "Buff" && f.status === "Fury") || false;
  if (!hasFuryFact) return false;
  // A Buff(Fury) fact only says the trait *applies* fury somewhere (Roaring
  // Reveille's Charge, Furious Demise's shroud entry, ...). Its stat bonuses are
  // fury-gated only when the description says so ("Fury grants ferocity",
  // "while under the effects of fury"). Without a description, keep the old
  // fact-only behaviour.
  if (!trait.description) return true;
  return _FURY_GATED_RE.test(trait.description);
}

// Wording the API uses for "this bonus applies while you have fury" — verified
// against every trait carrying a Buff(Fury) fact across all nine professions.
const _FURY_GATED_RE = /\bfury (?:gives|grants|increases)\b|\b(?:under|with) the effects? of fury\b|\bwhile (?:you have|affected by) fury\b/i;

// Attribute name a fact's text must mention (per target) to count as a stat bonus.
const _ATTR_TEXT_BY_TARGET = {
  Power: "Power", Precision: "Precision", Toughness: "Toughness", Vitality: "Vitality",
  Ferocity: "Ferocity", CritDamage: "Ferocity",
  ConditionDamage: "Condition Damage",
  Expertise: "Expertise", ConditionDuration: "Expertise",
  Concentration: "Concentration", BoonDuration: "Concentration",
  Healing: "Healing Power", HealingPower: "Healing Power",
};

/**
 * Trait skill-amount facts (heal, barrier, life-siphon damage/heal) share the
 * AttributeAdjust fact type with stat bonuses but carry a describing text
 * ("Healing", "Barrier", "Life Siphon Damage", "Damage while in Shroud", ...).
 * Genuine stat facts either omit text entirely (Imbued Haste), name the
 * attribute ("Additional Condition Damage", "Healing Power below 50% Health"),
 * or — when wiki-enriched — carry the lowercase attribute name ("expertise",
 * "condition Damage"), so the comparison must be case-insensitive. Verified
 * against every AttributeAdjust trait fact in the GW2 API and the
 * wiki-enriched catalogs of all nine professions.
 */
function _isSkillAmountFact(fact) {
  const text = fact.text;
  if (!text) return false;
  const attrName = _ATTR_TEXT_BY_TARGET[fact.target];
  if (!attrName) return false; // unknown target — leave to downstream mapping
  return !text.toLowerCase().includes(attrName.toLowerCase());
}

/**
 * Return the set of weapon type strings for the active weapon set.
 */
function _activeWeaponTypes(ctx) {
  const weapons = ctx?.equipment?.weapons || {};
  const underwater = Boolean(ctx?.underwaterMode);
  const set = Number(ctx?.activeWeaponSet) || 1;
  const types = new Set();
  if (underwater) {
    const key = `aquatic${set}`;
    if (weapons[key]) types.add(weapons[key]);
  } else {
    for (const prefix of ["mainhand", "offhand"]) {
      const key = `${prefix}${set}`;
      if (weapons[key]) types.add(weapons[key]);
    }
  }
  return types;
}

/**
 * Collect typed modifier objects from active traits.
 *
 * Modifier types emitted:
 *   - flatBonus:      { source, type, target, value, condition }
 *   - conversion:     { source, type, sourceAttr, target, percent, condition }
 *   - critChance:     { source, type, value, condition }
 *   - mightModifier:  { source, type, power, condi, condition }
 *   - burstRecharge:  { source, type, value, condition }
 *
 * @param {Object} ctx - Build context (has .specializations, .gameMode)
 * @param {Object} catalogs - Catalog data (has .traitById, .specializationById)
 * @param {Map} overrides - Overrides map from loadOverrides()
 * @returns {Array<Object>}
 */
function collectModifiers(ctx, catalogs, overrides) {
  const modifiers = [];
  if (!catalogs?.traitById) return modifiers;

  const gameMode = ctx?.gameMode || "pve";
  const activeWeaponTypes = _activeWeaponTypes(ctx);
  const activeTraitIds = collectActiveTraitIds(ctx, catalogs);
  if (!activeTraitIds.size) return modifiers;

  for (const traitId of activeTraitIds) {
    const source = `trait:${traitId}`;
    const override = overrides?.get(source) || null;

    // 1. Skip pet-stat-only traits
    if (override?.petStatOnly) continue;

    const trait = catalogs.traitById.get(traitId);

    // 2. mightOverride — emit mightModifier (no trait facts needed)
    if (override?.mightOverride) {
      modifiers.push({
        source,
        type: "mightModifier",
        power: override.mightOverride.power,
        condi: override.mightOverride.condi,
        condition: null,
      });
    }

    // 3. burstRechargeReduction from overrides
    if (override?.burstRechargeReduction != null) {
      modifiers.push({
        source,
        type: "burstRecharge",
        value: override.burstRechargeReduction,
        condition: null,
      });
    }

    if (!trait?.facts) continue;

    // Use per-mode facts when the wiki pipeline has separated them;
    // fall back to trait.facts (which may contain mixed-mode duplicates).
    const modeFacts = factsForMode(trait, gameMode);

    const fury = isFuryTrait(trait, traitId, overrides);
    // A trait may *apply* Fury (Buff/Fury fact) yet grant its own stat bonuses
    // unconditionally. Furious Demise, for example, grants fury on shroud entry
    // but its +180 Precision is a flat passive — not "while you have fury". The
    // unconditionalStats override opts such fury-granting traits out of fury-gating.
    // boonConditional traits (Imbued Haste, Chaotic Persistence, ...) only grant their
    // attributes while the player actually has that boon, so they are gated the same way
    // fury traits are — on the assumed-boon selection rather than applied unconditionally.
    const boonCond = override?.boonConditional || null;
    // toggleConditional traits (Hunter's Tactics) only apply while the player opts
    // in via the Conditional Buffs toggle of the same key (ctx.traitBuffStacks).
    const condition = override?.toggleConditional ? "toggle"
      : override?.berserkConditional ? "berserk"
      : boonCond ? "boon"
      : override?.unconditionalStats ? null
      : fury ? "fury" : null;
    const conditionBoon = boonCond?.boon || null;
    const conditionMinStacks = boonCond?.minStacks || 0;
    const conditionToggle = override?.toggleConditional || null;

    // 4. AttributeAdjust facts — flatBonus
    //    Skip for traits with mightOverride (the bonus is folded into per-stack values)
    //    Skip for stackingBuffStats traits: their AttributeAdjust facts report the
    //    max-stack total of an earned, in-combat stacking buff (e.g. Attacker's
    //    Insight), not a passive bonus — counting them would inflate the baseline.
    if (!override?.mightOverride && !override?.stackingBuffStats) {
      const byTarget = new Map();
      for (const fact of modeFacts) {
        if (fact.type !== "AttributeAdjust" || !fact.target || fact.value == null) continue;
        if (_isSkillAmountFact(fact)) continue;
        if (!byTarget.has(fact.target)) byTarget.set(fact.target, []);
        byTarget.get(fact.target).push(fact.value);
      }
      // weaponConditional: multiply flat bonuses when an active weapon matches
      const wc = override?.weaponConditional;
      const weaponMatch = wc && wc.weapons?.some((w) => activeWeaponTypes.has(w));
      // attunementConditional: Power Overwhelming doubles its Power while attuned to fire
      const ac = override?.attunementConditional;
      const attunementMatch = ac && ac.attunements?.some(
        (a) => String(a).toLowerCase() === String(ctx?.activeAttunement || "").toLowerCase()
      );

      for (const [target, values] of byTarget) {
        const statKey = CONVERSION_TARGET_MAP[target] || target;
        const idx = gameMode === "wvw" ? Math.min(1, values.length - 1) : 0;
        const base = values[idx];
        let value = weaponMatch ? base * wc.multiplier : base;
        if (attunementMatch) value *= ac.multiplier;
        modifiers.push({
          source,
          type: "flatBonus",
          target: statKey,
          value,
          condition,
          conditionBoon,
          conditionMinStacks,
          ...(conditionToggle && { conditionToggle }),
        });
      }
    }

    // 5. BuffConversion / AttributeConversion facts — conversion
    //    Group by source+target pair and pick PvE (index 0) or WvW (index 1),
    //    mirroring the dedup logic used for AttributeAdjust facts above.
    const convByPair = new Map();
    for (const fact of modeFacts) {
      if (fact.type !== "AttributeConversion" && fact.type !== "BuffConversion") continue;
      if (!fact.source || !fact.target || !fact.percent) continue;
      const pairKey = `${fact.source}|${fact.target}`;
      if (!convByPair.has(pairKey)) convByPair.set(pairKey, []);
      convByPair.get(pairKey).push(fact);
    }
    for (const [, facts] of convByPair) {
      const idx = gameMode === "wvw" ? Math.min(1, facts.length - 1) : 0;
      const fact = facts[idx];
      const targetKey = CONVERSION_TARGET_MAP[fact.target] || fact.target;
      modifiers.push({
        source,
        type: "conversion",
        sourceAttr: fact.source,
        target: targetKey,
        percent: fact.percent,
        condition: null,
      });
    }

    // 6. "Critical Chance Increase" Percent facts — critChance
    //    Fury traits: condition = "fury" (applied only when fury is assumed)
    //    Boon-conditional traits: condition = "boon" (applied only when that boon is assumed)
    //    Berserk traits: condition = "berserk" (applied only when berserk is active)
    //    Non-fury/non-berserk traits: condition = null (passive, always active)
    //    Skip traits with ignoreCritChance (skill-specific crit like Opening Strike, stealth, bursts)
    if (!override?.ignoreCritChance) {
      const critFacts = modeFacts.filter(
        (f) => f.type === "Percent" && f.text === "Critical Chance Increase" && f.percent
      );
      if (critFacts.length > 0) {
        const idx = gameMode === "wvw" ? Math.min(1, critFacts.length - 1) : 0;
        modifiers.push({
          source,
          type: "critChance",
          value: critFacts[idx].percent,
          condition,
          conditionBoon,
          conditionMinStacks,
          ...(conditionToggle && { conditionToggle }),
        });
      }
    }

    // 7. Minor traits with "burst" in description and "Recharge Reduced" Percent facts
    if (trait.slot === "Minor" && trait.description?.toLowerCase().includes("burst")) {
      const rechargeFacts = modeFacts.filter(
        (f) => f.type === "Percent" && f.text === "Recharge Reduced" && f.percent
      );
      for (const fact of rechargeFacts) {
        modifiers.push({
          source,
          type: "burstRecharge",
          value: fact.percent,
          condition: null,
        });
      }
    }
  }

  return modifiers;
}

module.exports = { collectActiveTraitIds, isFuryTrait, collectModifiers, isSkillAmountFact: _isSkillAmountFact };
