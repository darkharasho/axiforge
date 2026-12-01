"use strict";

const {
  BOON_NAMES, CONDITION_NAMES, CONDITION_NAME_NORMALIZE,
  BOON_DISPLAY_ORDER, CONDITION_DISPLAY_ORDER, CONDITION_VERB_FORMS,
  BUFF_FACT_TYPES,
} = require("./constants");
const { factsForMode, traitedFactsForMode } = require("./facts");

function normalizeName(status) {
  return CONDITION_NAME_NORMALIZE[status] || status;
}

function isAllyTargeted(description, statusName, allBoonNames) {
  if (!description) return false;
  const desc = description.toLowerCase();
  const statusLower = statusName.toLowerCase();
  const sentences = desc.split(".");

  // Check if boon name in ally sentence
  let foundInAllySentence = false;
  let foundInDescription = false;
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    const hasAlly = /\balli(?:es|ed)?\b/.test(trimmed) || /\bally\b/.test(trimmed);
    const hasBoon = trimmed.includes(statusLower);
    if (hasBoon) foundInDescription = true;
    if (hasBoon && hasAlly) foundInAllySentence = true;
  }

  if (foundInAllySentence) return true;
  if (foundInDescription) return false;

  // Boon not named in description — check for generic ally mention
  const hasGenericAlly = /\balli(?:es|ed)?\b/.test(desc) || /\bally\b/.test(desc);
  if (!hasGenericAlly) return false;

  // But if specific boons ARE named with allies, this unnamed one is probably self
  if (allBoonNames && allBoonNames.length > 0) {
    for (const otherBoon of allBoonNames) {
      const otherLower = otherBoon.toLowerCase();
      if (otherLower === statusLower) continue;
      for (const sentence of sentences) {
        const trimmed = sentence.trim();
        const hasAlly = /\balli(?:es|ed)?\b/.test(trimmed) || /\bally\b/.test(trimmed);
        if (trimmed.includes(otherLower) && hasAlly) return false;
      }
    }
  }

  return true;
}

const SELF_MARKERS = /\byourself\b|\bself-inflict/;
const FOE_MARKERS = /\bfoes?\b|\benem(?:y|ies)\b|\btargets?\b/;

/**
 * Classify who a condition fact lands on: "foe" (the default and overwhelmingly
 * common case), "self" (e.g. Corrupt Boon's "Poison yourself" — whose only
 * condition fact is the *self* poison), or "mixed" (e.g. Blood Is Power's
 * "Bleed yourself ... and bleed your target").
 *
 * The GW2 API attaches no target to Buff facts, so this reads the description.
 * Descriptions name conditions by verb ("Poison yourself"), hence CONDITION_VERB_FORMS.
 * Unknown / unparseable descriptions fall back to "foe" so we never hide real coverage.
 */
function classifyConditionTarget(description, statusName) {
  if (!description) return "foe";
  const forms = CONDITION_VERB_FORMS[statusName] || [statusName];
  const desc = description.toLowerCase();

  // Split on sentence *and* clause boundaries — "Bleed yourself to grant might to
  // allies around you and bleed your target." is one sentence naming both targets.
  const clauses = desc.split(/[.;]|\band\b/);

  let sawSelf = false;
  let sawFoe = false;
  for (const raw of clauses) {
    const clause = raw.trim();
    if (!clause) continue;
    const namesCondition = forms.some((f) => clause.includes(f));
    if (!namesCondition) continue;
    if (SELF_MARKERS.test(clause)) sawSelf = true;
    if (FOE_MARKERS.test(clause)) sawFoe = true;
  }

  if (sawSelf && sawFoe) return "mixed";
  if (sawSelf) return "self";
  return "foe";
}

function isTieredBurst(entity) {
  return Array.isArray(entity.categories) && entity.categories.includes("Burst");
}

/**
 * Warrior bursts list one buff fact per adrenaline level (Arcing Slice: Fury
 * 8s / 12s / 16s). They are tiers of one application, not three sources, so
 * keep only the longest — the full-adrenaline burst — for each buff.
 */
function keepFullAdrenalineTier(facts) {
  const best = new Map(); // status|stacks|context → fact
  let context = null;
  const keyed = facts.map((fact) => {
    if (fact.type === "NoData" && fact.text) context = fact.text;
    if (!BUFF_FACT_TYPES.has(fact.type) || !fact.status) return null;
    const key = `${fact.status}|${fact.apply_count || 1}|${context}`;
    const prev = best.get(key);
    if (!prev || (fact.duration || 0) > (prev.duration || 0)) best.set(key, fact);
    return key;
  });
  return facts.filter((fact, i) => keyed[i] === null || best.get(keyed[i]) === fact);
}

function analyzeBoons(skills, traits, overrides, activeTraitIds, relics, gameMode) {
  const boonMap = new Map(); // name → { name, sources: [] }
  const condMap = new Map();

  // Check for Twisted Medicine override
  const twistedMedicineOverride = overrides.get("trait:2220");
  const hasTwistedMedicine = activeTraitIds && twistedMedicineOverride &&
    activeTraitIds.has(2220);

  // The requiring trait's mode split decides which traited facts apply (#348).
  const traitById = new Map();
  for (const t of traits || []) if (t && t.id != null) traitById.set(Number(t.id), t);

  function processEntity(entity, type) {
    // Mode-split entities keep their WvW/PvP values in separate arrays (e.g.
    // Feverish Pulse grants alacrity in PvE but quickness in WvW), so coverage
    // has to read the list for the build's game mode, not the PvE default.
    const baseFacts = factsForMode(entity, gameMode);
    const description = entity.description || "";

    // Merge traited_facts when the required trait is active (mirrors detail-panel logic).
    // Entries with an `overrides` index replace the base fact at that position;
    // entries without `overrides` are appended (e.g., Specter Wells gaining Resistance).
    let facts = baseFacts;
    // Facts a trait appends to the skill. The skill's description predates the
    // trait, so it never names these boons (#350).
    const appendedTraitFacts = new Set();
    const traitedFacts = traitedFactsForMode(entity.traitedFacts, traitById, gameMode);
    if (traitedFacts.length && activeTraitIds && activeTraitIds.size) {
      facts = [...baseFacts];
      for (const tf of traitedFacts) {
        if (!activeTraitIds.has(Number(tf.requires_trait))) continue;
        const { requires_trait: _r, overrides, ...factData } = tf;
        if (overrides !== undefined && overrides !== null && overrides >= 0 && overrides < facts.length) {
          facts[overrides] = factData;
        } else if (overrides === undefined || overrides === null) {
          facts.push(factData);
          appendedTraitFacts.add(factData);
        }
      }
    }

    if (isTieredBurst(entity)) facts = keepFullAdrenalineTier(facts);

    // Collect all boon names from this entity for ally classification
    const entityBoonNames = [];
    for (const fact of facts) {
      if (!BUFF_FACT_TYPES.has(fact.type)) continue;
      const name = normalizeName(fact.status);
      if (BOON_NAMES.has(name)) entityBoonNames.push(name);
    }

    // Track section context from NoData facts
    let currentContext = null;

    for (const fact of facts) {
      if (fact.type === "NoData" && fact.text) {
        currentContext = fact.text;
        continue;
      }

      if (!BUFF_FACT_TYPES.has(fact.type)) continue;
      if (!fact.status) continue;

      const name = normalizeName(fact.status);
      const stacks = fact.apply_count || 1;
      const duration = fact.duration || 0;

      const isBoon = BOON_NAMES.has(name);
      const isCondition = CONDITION_NAMES.has(name);
      if (!isBoon && !isCondition) continue;

      // Determine ally targeting
      let isAlly = isAllyTargeted(description, name, entityBoonNames);
      // A boon a trait adds goes to whoever the skill already targets: Roaring
      // Reveille's Resistance on Call of Valor reaches the allies the skill
      // grants vigor to. The "other boons are named for allies, so this one is
      // self" rule only makes sense for the skill's own facts.
      if (!isAlly && appendedTraitFacts.has(fact) && !description.toLowerCase().includes(name.toLowerCase())) {
        isAlly = isAllyTargeted(description, name, []);
      }

      // Twisted Medicine override
      if (hasTwistedMedicine && entity.categories) {
        const cats = entity.categories.map((c) => c.toLowerCase());
        const allyTargetedCats = twistedMedicineOverride.allyTargeted || [];
        if (allyTargetedCats.some((c) => cats.includes(c.toLowerCase()))) {
          isAlly = true;
        }
      }

      const source = {
        type,
        name: entity.name || "",
        sourceName: entity.name || "",
        stacks,
        duration,
        isAlly,
        context: currentContext,
      };
      // isAlly is a boon concept; conditions care about foe-vs-self instead.
      if (isCondition) source.target = classifyConditionTarget(description, name);

      const map = isBoon ? boonMap : condMap;
      if (!map.has(name)) {
        map.set(name, { name, sources: [] });
      }

      // Deduplicate by (sourceName, stacks, duration, context)
      const entry = map.get(name);
      const isDuplicate = entry.sources.some(
        (s) => s.sourceName === source.sourceName &&
               s.stacks === source.stacks &&
               s.duration === source.duration &&
               s.context === source.context
      );
      if (!isDuplicate) {
        entry.sources.push(source);
      }
    }
  }

  for (const skill of skills || []) {
    if (skill) processEntity(skill, "skill");
  }
  for (const trait of traits || []) {
    if (trait) processEntity(trait, "trait");
  }
  // Relics carry GW2-API-shaped facts too (see gw2Data/relicFacts.json), so the
  // same fact walk applies — they just arrive from equipment rather than the
  // skill/trait catalog.
  for (const relic of relics || []) {
    if (relic) processEntity(relic, "relic");
  }

  // Sort boons by display order
  const boonOrder = new Map(BOON_DISPLAY_ORDER.map((name, i) => [name, i]));
  const boons = [...boonMap.values()].sort((a, b) => {
    const ai = boonOrder.has(a.name) ? boonOrder.get(a.name) : 999;
    const bi = boonOrder.has(b.name) ? boonOrder.get(b.name) : 999;
    return ai - bi;
  });

  // Sort conditions by display order (damaging first), unknowns last
  const condOrder = new Map(CONDITION_DISPLAY_ORDER.map((name, i) => [name, i]));
  const conditions = [...condMap.values()].sort((a, b) => {
    const ai = condOrder.has(a.name) ? condOrder.get(a.name) : 999;
    const bi = condOrder.has(b.name) ? condOrder.get(b.name) : 999;
    return ai - bi || a.name.localeCompare(b.name);
  });

  return { boons, conditions };
}

module.exports = { analyzeBoons, isAllyTargeted, classifyConditionTarget, normalizeName };
