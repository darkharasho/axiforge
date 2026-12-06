// Crowd control (CC) detection — finds the hard CC a build's skills and traits
// apply, for party coverage (#354).
//
// The GW2 API has no dedicated CC fact type. A CC shows up as:
//   - a Time fact named after it ("Stun", "Daze", "Knockdown", "Float", "Sink"),
//     sometimes qualified ("Close-Range Stun", "Initial Daze", "Weakened Foe Knockdown");
//   - a Distance/Number fact for displacement ("Knockback", "Launch", "Pull",
//     "Maximum Pushback");
//   - a Buff/PrefixedBuff fact whose status is the CC ("Fear", "Taunt", "Daze"),
//     or a wiki effect labelled with it (Tides of Time: "Temporal Stasis", alt=Stun);
//   - a wiki-parsed fact tagged with `control` (the parser sets it on every CC
//     fact, including ones the wiki labels by something else, e.g. "Width").
// Lookalikes that are NOT CC on a foe are excluded explicitly: stun breaks,
// self-stuns, "Missile Launch Interval", "Blades Launched", "Time Sink",
// "Defiant Stance", defiance-damage numbers.

export const CC_DISPLAY_ORDER = [
  "Stun", "Daze", "Knockdown", "Knockback", "Launch", "Pull", "Float", "Sink", "Fear", "Taunt",
];

// Fact text → CC type. Order matters: the first pattern that matches wins.
const TEXT_PATTERNS = [
  ["Stun", /\bstun\b/i],
  ["Daze", /\bdaze\b/i],
  ["Knockdown", /\bknockdown\b/i],
  ["Knockback", /\b(knockback|pushback)\b/i],
  ["Launch", /\blaunch\b/i],
  ["Pull", /\bpull\b/i],
  ["Float", /\bfloat\b/i],
  ["Sink", /\bsink\b/i],
];

// Text that names a CC word but isn't one applied to a foe.
const EXCLUDED_TEXT = /self-stun|breaks? stun|stun ?break|interval|launched|defian|damage|recharge|radius|increase|per hit/i;

const CONTROL_FACT_TYPES = new Set(["Time", "Distance", "Number", "NoData"]);
// Same set as BUFF_FACT_TYPES in packages/gw2-data/src/engine/constants.js
// (renderer modules other than engine-bridge.js don't import the CJS engine).
const BUFF_FACT_TYPES = new Set(["Buff", "ApplyBuffCondition", "PrefixedBuff"]);
const STATUS_TO_CC = new Map(CC_DISPLAY_ORDER.map((t) => [t.toLowerCase(), t]));

function _factsForMode(entity, gameMode) {
  if (gameMode === "wvw" && Array.isArray(entity.wvwFacts)) return entity.wvwFacts;
  if (gameMode === "pvp" && Array.isArray(entity.pvpFacts)) return entity.pvpFacts;
  return Array.isArray(entity.facts) ? entity.facts : [];
}

/** The CC type a single fact applies, or null. */
export function ccTypeOfFact(fact) {
  if (!fact || typeof fact !== "object") return null;
  if (typeof fact.control === "string") return STATUS_TO_CC.get(fact.control.trim().toLowerCase()) || null;
  if (BUFF_FACT_TYPES.has(fact.type)) {
    const name = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
    return STATUS_TO_CC.get(name(fact.status)) || STATUS_TO_CC.get(name(fact.text)) || null;
  }
  if (!CONTROL_FACT_TYPES.has(fact.type)) return null;
  const text = String(fact.text || "");
  if (!text || EXCLUDED_TEXT.test(text)) return null;
  for (const [ccType, re] of TEXT_PATTERNS) {
    if (re.test(text)) return ccType;
  }
  return null;
}

/** The CC types an entity (skill or trait) applies, in display order. */
export function ccTypesOfEntity(entity, gameMode = "pve") {
  if (!entity) return [];
  const found = new Set();
  for (const fact of _factsForMode(entity, gameMode)) {
    const t = ccTypeOfFact(fact);
    if (t) found.add(t);
  }
  return CC_DISPLAY_ORDER.filter((t) => found.has(t));
}

/**
 * Analyze the CC a build brings.
 * Returns one entry per (CC type, source), deduplicated by name:
 *   { ccType, sourceType, sourceName, skillIcon, skillDescription, skillFacts }
 */
export function analyzeCrowdControl(skills = [], traits = [], gameMode = "pve") {
  const results = [];
  const seen = new Set();
  const add = (entity, sourceType) => {
    if (!entity) return;
    for (const ccType of ccTypesOfEntity(entity, gameMode)) {
      const key = `${ccType}::${entity.name || entity.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        ccType,
        sourceType,
        sourceName: entity.name || "",
        skillIcon: entity.icon || "",
        skillDescription: entity.description || "",
        skillFacts: _factsForMode(entity, gameMode),
      });
    }
  };
  for (const skill of skills || []) add(skill, "skill");
  for (const trait of traits || []) add(trait, "trait");
  return results;
}
