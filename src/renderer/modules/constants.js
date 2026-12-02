// GW2 CDN and wiki image base URLs
// Boon/condition art from gw2-class-icons (bundled; resolves to a URL in Electron and the SPA).
import boon_aegis from "gw2-class-icons/boons/svg/aegis.svg?url";
import boon_alacrity from "gw2-class-icons/boons/svg/alacrity.svg?url";
import boon_fury from "gw2-class-icons/boons/svg/fury.svg?url";
import boon_might from "gw2-class-icons/boons/svg/might.svg?url";
import boon_protection from "gw2-class-icons/boons/svg/protection.svg?url";
import boon_quickness from "gw2-class-icons/boons/svg/quickness.svg?url";
import boon_regeneration from "gw2-class-icons/boons/svg/regeneration.svg?url";
import boon_resistance from "gw2-class-icons/boons/svg/resistance.svg?url";
import boon_resolution from "gw2-class-icons/boons/svg/resolution.svg?url";
import boon_stability from "gw2-class-icons/boons/svg/stability.svg?url";
import boon_swiftness from "gw2-class-icons/boons/svg/swiftness.svg?url";
import boon_vigor from "gw2-class-icons/boons/svg/vigor.svg?url";
import cond_bleeding from "gw2-class-icons/conditions/svg/bleeding.svg?url";
import cond_blind from "gw2-class-icons/conditions/svg/blind.svg?url";
import cond_burning from "gw2-class-icons/conditions/svg/burning.svg?url";
import cond_chilled from "gw2-class-icons/conditions/svg/chilled.svg?url";
import cond_confusion from "gw2-class-icons/conditions/svg/confusion.svg?url";
import cond_crippled from "gw2-class-icons/conditions/svg/crippled.svg?url";
import cond_fear from "gw2-class-icons/conditions/svg/fear.svg?url";
import cond_immobile from "gw2-class-icons/conditions/svg/immobile.svg?url";
import cond_poison from "gw2-class-icons/conditions/svg/poison.svg?url";
import cond_slow from "gw2-class-icons/conditions/svg/slow.svg?url";
import cond_taunt from "gw2-class-icons/conditions/svg/taunt.svg?url";
import cond_torment from "gw2-class-icons/conditions/svg/torment.svg?url";
import cond_vulnerability from "gw2-class-icons/conditions/svg/vulnerability.svg?url";
import cond_weakness from "gw2-class-icons/conditions/svg/weakness.svg?url";

export const _RW = "https://render.guildwars2.com/file";
export const _WK = "https://wiki.guildwars2.com/images";

// Conduit (spec unknown) F2 skill variant mapping: legend swap skill ID → Release Potential skill ID.
// Each stance has two known swap skill IDs (active/inactive forms); both map to the same variant.
export const CONDUIT_F2_BY_SWAP = new Map([
  [27659, 78845], [28134, 78845], // Legendary Assassin Stance → Release Potential: Assassin
  [26650, 78895], [28419, 78895], // Legendary Dwarf Stance    → Release Potential: Warrior
  [28376, 78615], [28494, 78615], // Legendary Demon Stance    → Release Potential: Mesmer
  [28141, 78501], [28195, 78501], // Legendary Centaur Stance  → Release Potential: Monk
  [76610, 78661],                 // Legendary Entity Stance   → Release Potential: Dervish
]);

// For 4-stat combos: first 2 stats are major (0.3 multiplier), last 2 are minor (0.165 multiplier)
export const STAT_COMBOS = [
  { label: "Berserker's",   stats: ["Power", "Precision", "Ferocity"] },
  { label: "Marauder's",    stats: ["Power", "Precision", "Vitality", "Ferocity"] },
  { label: "Assassin's",    stats: ["Precision", "Power", "Ferocity"] },
  { label: "Valkyrie",      stats: ["Power", "Vitality", "Ferocity"] },
  { label: "Dragon's",      stats: ["Power", "Ferocity", "Vitality", "Precision"] },
  { label: "Viper's",       stats: ["Power", "ConditionDamage", "Precision", "Expertise"] },
  { label: "Grieving",      stats: ["Power", "ConditionDamage", "Ferocity", "Precision"] },
  { label: "Sinister",      stats: ["ConditionDamage", "Power", "Precision"] },
  { label: "Dire",          stats: ["ConditionDamage", "Toughness", "Vitality"] },
  { label: "Rabid",         stats: ["ConditionDamage", "Toughness", "Precision"] },
  { label: "Carrion",       stats: ["ConditionDamage", "Power", "Vitality"] },
  { label: "Trailblazer's", stats: ["Toughness", "ConditionDamage", "Vitality", "Expertise"] },
  { label: "Knight's",      stats: ["Toughness", "Power", "Precision"] },
  { label: "Soldier's",     stats: ["Power", "Toughness", "Vitality"] },
  { label: "Sentinel's",    stats: ["Vitality", "Power", "Toughness"] },
  { label: "Wanderer's",    stats: ["Power", "Vitality", "Toughness", "Concentration"] },
  { label: "Diviner's",     stats: ["Power", "Concentration", "Ferocity", "Precision"] },
  { label: "Cleric's",      stats: ["HealingPower", "Toughness", "Power"] },
  { label: "Minstrel's",    stats: ["Toughness", "HealingPower", "Vitality", "Concentration"] },
  { label: "Harrier's",     stats: ["Power", "HealingPower", "Concentration"] },
  { label: "Ritualist's",   stats: ["Vitality", "ConditionDamage", "Expertise", "Concentration"] },
  { label: "Seraph",        stats: ["Precision", "ConditionDamage", "HealingPower", "Concentration"] },
  { label: "Crusader",       stats: ["Power", "Toughness", "Ferocity", "HealingPower"] },
  { label: "Zealot's",      stats: ["Power", "Precision", "HealingPower"] },
  { label: "Giver's",       stats: ["Toughness", "HealingPower", "Concentration"] },
  { label: "Celestial",     stats: ["Power", "Precision", "Toughness", "Vitality", "ConditionDamage", "Ferocity", "HealingPower", "Expertise", "Concentration"] },
  // Added in issue #133 — missing PvE / WvW stat sets
  { label: "Apothecary's",  stats: ["HealingPower", "Toughness", "ConditionDamage"] },
  { label: "Magi's",        stats: ["HealingPower", "Precision", "Vitality"] },
  { label: "Shaman's",      stats: ["Vitality", "ConditionDamage", "HealingPower"] },
  { label: "Rampager's",    stats: ["Precision", "Power", "ConditionDamage"] },
  { label: "Cavalier's",    stats: ["Toughness", "Power", "Ferocity"] },
  { label: "Nomad's",       stats: ["Toughness", "Vitality", "HealingPower"] },
  { label: "Settler's",     stats: ["Toughness", "ConditionDamage", "HealingPower"] },
  { label: "Giver's",       stats: ["Toughness", "HealingPower", "Concentration"] },
  { label: "Captain's",     stats: ["Toughness", "Power", "HealingPower"] },
  { label: "Vigilant",      stats: ["Power", "Toughness", "Concentration"] },
  { label: "Apostate's",    stats: ["ConditionDamage", "Toughness", "HealingPower"] },
  { label: "Plaguedoctor's", stats: ["ConditionDamage", "Vitality", "HealingPower", "Concentration"] },
  { label: "Marshal's",     stats: ["Power", "HealingPower", "Precision", "ConditionDamage"] },
  { label: "Demolisher",    stats: ["Power", "Precision", "Toughness", "Ferocity"] },
  { label: "Commander's",   stats: ["Power", "Precision", "Toughness", "Concentration"] },
];

// In WvW, Celestial gear does not grant Expertise or Concentration.
const WVW_CELESTIAL_EXCLUDED = new Set(["Expertise", "Concentration"]);

/**
 * Return the effective stats array for a combo, accounting for game-mode restrictions.
 * In WvW, Celestial excludes Expertise and Concentration.
 */
export function getEffectiveStats(combo, gameMode) {
  if (!combo) return [];
  if (gameMode === "wvw" && combo.label === "Celestial") {
    return combo.stats.filter((s) => !WVW_CELESTIAL_EXCLUDED.has(s));
  }
  return combo.stats;
}

export const STAT_COMBOS_BY_LABEL = new Map(
  STAT_COMBOS.flatMap((c) => {
    const entries = [[c.label, c]];
    // Add alias without "'s" so imported builds (e.g. "Wanderer") resolve correctly
    if (c.label.endsWith("'s")) entries.push([c.label.slice(0, -2), c]);
    return entries;
  })
);

// Ascended/Legendary stat weights per slot.
// p/s = 3-stat major/minor; p4/s4 = 4-stat major/minor; c = Celestial per-stat.
// Derived from GW2 API attribute_adjustment × stat multipliers (0.35/0.25/0.3/0.165).
export const SLOT_WEIGHTS = {
  head:       { p: 63,  s: 45,  p4: 54,  s4: 30, c: 30 },
  shoulders:  { p: 47,  s: 34,  p4: 40,  s4: 22, c: 22 },
  chest:      { p: 141, s: 101, p4: 121, s4: 66, c: 66 },
  hands:      { p: 47,  s: 34,  p4: 40,  s4: 22, c: 22 },
  legs:       { p: 94,  s: 67,  p4: 81,  s4: 44, c: 44 },
  feet:       { p: 47,  s: 34,  p4: 40,  s4: 22, c: 22 },
  mainhand1:  { p: 125, s: 90,  p4: 107, s4: 59, c: 59 },
  offhand1:   { p: 125, s: 90,  p4: 107, s4: 59, c: 59 },
  mainhand2:  { p: 125, s: 90,  p4: 107, s4: 59, c: 59 },
  offhand2:   { p: 125, s: 90,  p4: 107, s4: 59, c: 59 },
  back:       { p: 63,  s: 40,  p4: 51,  s4: 27, c: 28 },
  amulet:     { p: 157, s: 108, p4: 132, s4: 71, c: 72 },
  ring1:      { p: 126, s: 85,  p4: 105, s4: 56, c: 57 },
  ring2:      { p: 126, s: 85,  p4: 105, s4: 56, c: 57 },
  accessory1: { p: 110, s: 74,  p4: 92,  s4: 49, c: 50 },
  accessory2: { p: 110, s: 74,  p4: 92,  s4: 49, c: 50 },
  breather:   { p: 63,  s: 45,  p4: 54,  s4: 30, c: 30 },
  aquatic1:   { p: 251, s: 179, p4: 215, s4: 118, c: 118 },
  aquatic2:   { p: 251, s: 179, p4: 215, s4: 118, c: 118 },
};

// Two-handed land weapon stat weights (same as aquatic — attribute_adjustment 716.8).
export const TWO_HAND_WEIGHTS = { p: 251, s: 179, p4: 215, s4: 118, c: 118 };

export const EQUIP_ARMOR_SLOTS = [
  { key: "head",      label: "Head",      icon: "Head_slot.png" },
  { key: "shoulders", label: "Shoulders", icon: "Shoulder_slot.png" },
  { key: "chest",     label: "Chest",     icon: "Chest_slot.png" },
  { key: "hands",     label: "Hands",     icon: "Hand_slot.png" },
  { key: "legs",      label: "Legs",      icon: "Leg_slot.png" },
  { key: "feet",      label: "Feet",      icon: "Feet_slot.png" },
];

export const EQUIP_WEAPON_SETS = [
  [{ key: "mainhand1", label: "Main Hand", hand: "main" }, { key: "offhand1", label: "Off Hand", hand: "off" }],
  [{ key: "mainhand2", label: "Main Hand", hand: "main" }, { key: "offhand2", label: "Off Hand", hand: "off" }],
];

export { GW2_WEAPONS, GW2_WEAPONS_BY_ID } from "../../../packages/forge-render/src/weapons.js";

// Exotic level 80 weapon strength midpoints (avg of min/max per wiki.guildwars2.com/wiki/Weapon_strength).
export const WEAPON_STRENGTH_MIDPOINT = {
  axe: 952.5, dagger: 952.5, mace: 952.5, pistol: 952.5, sword: 952.5, scepter: 952.5,
  focus: 857.5, shield: 857.5, torch: 857.5, warhorn: 857,
  greatsword: 1047.5, hammer: 1048, longbow: 1000, rifle: 1095.5, shortbow: 952.5, staff: 1048,
  spear: 952.5, trident: 952.5, harpoon: 952.5,
};

export const EQUIP_TRINKET_SLOTS = [
  { key: "back",       label: "Back",        icon: "Back_slot.png",    filledIcon: "https://render.guildwars2.com/file/5EBEA1A467236237FCBACDC09969647956C4A371/1701118.png" },
  { key: "amulet",     label: "Amulet",      icon: "Amulet_slot.png",  filledIcon: "https://render.guildwars2.com/file/4944FD054FD80D805B0BFFB2DA60363A7DD31FDB/1614376.png" },
  { key: "ring1",      label: "Ring 1",      icon: "Trinket_slot.png", filledIcon: "https://render.guildwars2.com/file/EAA61AAF9BEF031104FD063C0A301A520EF5F5E6/1614682.png" },
  { key: "ring2",      label: "Ring 2",      icon: "Trinket_slot.png", filledIcon: "https://render.guildwars2.com/file/EAA61AAF9BEF031104FD063C0A301A520EF5F5E6/1614682.png" },
  { key: "accessory1", label: "Accessory 1", icon: "Trinket_slot.png", filledIcon: "https://render.guildwars2.com/file/741D3F520D1DFD7BB9A35AD50FC75152D2B3CA6B/1614709.png" },
  { key: "accessory2", label: "Accessory 2", icon: "Trinket_slot.png", filledIcon: "https://render.guildwars2.com/file/741D3F520D1DFD7BB9A35AD50FC75152D2B3CA6B/1614709.png" },
];

export const EQUIP_UNDERWATER_SLOTS = [
  { key: "breather", label: "Breather",  icon: `${_WK}/8/88/Breathing_apparatus_slot.png`, filledIcon: `${_WK}/0/08/Selachimorpha.png` },
  { key: "aquatic1", label: "Weapon 1",  hand: "aquatic" },
  { key: "aquatic2", label: "Weapon 2",  hand: "aquatic" },
];

// Underwater mode constants
export const MECHANIST_DEPTH_CHARGES_ID = 63210;
export const MECHANIST_SPEC_ID = 70;

// Revenant legends blocked underwater (legend string IDs from GW2 API)
// Legend1 = Glint (Herald elite spec, spec ID 52), Legend5 = Kalla (Renegade elite spec, spec ID 63)
export const UNDERWATER_BLOCKED_LEGENDS = new Set(["Legend1", "Legend5"]);

// Ranger pet environments. The GW2 API has no environment field, so these are
// hardcoded from the wiki's pet taxonomy table:
// https://wiki.guildwars2.com/wiki/Pet#Taxonomy
// Any pet not listed in either set is terrestrial (land only).
// Aquatic-only pets (underwater only):
export const AQUATIC_ONLY_PET_IDS = new Set([
  21,                           // Shark
  40,                           // Armor Fish
  41, 42, 43,                   // Jellyfish: Blue, Red, Rainbow
]);
// Amphibious pets (land and underwater):
export const AMPHIBIOUS_PET_IDS = new Set([
  7, 12, 18, 19, 45,            // Drakes: Salamander, Marsh, Ice, River, Reef
  6, 26, 27,                    // Devourers: Carrion, Whiptail, Lashtail
  1, 9, 11, 47, 63,             // Felines: Jungle Stalker, Snow Leopard, Jaguar, Tiger, White Tiger
  5, 20, 23, 24, 25,            // Ursines: Brown Bear, Murellow, Black Bear, Polar Bear, Arctodus
  73,                           // River Otter
]);

// Whether a pet may go in a land slot (isAquaticSlot=false) or an underwater slot.
export function isPetAllowedInSlot(petId, isAquaticSlot) {
  const id = Number(petId);
  if (AMPHIBIOUS_PET_IDS.has(id)) return true;
  return AQUATIC_ONLY_PET_IDS.has(id) === Boolean(isAquaticSlot);
}

// Slot sets for stat computation mode switching
export const LAND_ONLY_SLOTS = new Set(["head", "mainhand1", "offhand1", "mainhand2", "offhand2"]);
export const AQUATIC_SLOTS = new Set(["breather", "aquatic1", "aquatic2"]);

export const PROFESSION_WEIGHT = {
  Elementalist: "light", Mesmer: "light", Necromancer: "light",
  Engineer: "medium", Ranger: "medium", Thief: "medium",
  Guardian: "heavy", Warrior: "heavy", Revenant: "heavy",
};

// Profession -> accent id. Defined in accents.js next to the legacy map that
// has to agree with it; re-exported here because this is where callers look.
export { PROFESSION_ACCENTS } from "./accents.js";

// Total defense from a full set of level 80 Ascended/Legendary armor (6 pieces).
// Armor (derived stat) = Toughness + total defense.
export const ARMOR_DEFENSE_BY_WEIGHT = { light: 967, medium: 1118, heavy: 1271 };

const _R = "https://render.guildwars2.com/file";
export const LEGENDARY_ARMOR_ICONS = {
  light: {
    head:      `${_R}/06146C9BD029041178F50B5D9ACD0A76E7051408/1634576.png`,
    shoulders: `${_R}/A77403E5F0EB03E46E686B12297A04707AF50278/1634579.png`,
    chest:     `${_R}/C8FB494379CC98171EFB0F13923CACFD047743B3/1634574.png`,
    hands:     `${_R}/9703DBC0926F6BB4072032E6B55BE593F6B750CD/1634575.png`,
    legs:      `${_R}/65A4D3A41592D10EEABD0BC0D611F13A383B0261/1634577.png`,
    feet:      `${_R}/FD60D4E3986FA46F4FEBB8131B65159195260B19/1634578.png`,
  },
  medium: {
    head:      `${_R}/49092A1358E528DEC67EFA1C090546ED034642E2/1634588.png`,
    shoulders: `${_R}/CF7609512FC6527D805F2B74F26AF4549FF4E808/1634591.png`,
    chest:     `${_R}/57360F35D1210D12010F6AE772382450A07D08F6/1634586.png`,
    hands:     `${_R}/C57E5E5FA69261A2503CBB50080A6C023A155C49/1634587.png`,
    legs:      `${_R}/EBD907C061747927AE062D1B41BC13D0EAF14AD5/1634589.png`,
    feet:      `${_R}/BF4C6A48BA02BD6D6AC32F1E9C3F32A50399E336/1634590.png`,
  },
  heavy: {
    head:      `${_R}/2695A8E44B7F07EF15A20857790EFCA91513F5F0/1634565.png`,
    shoulders: `${_R}/0F0F4BE73C9316BAA4956A3AA622CB0AE84D9CEA/1634567.png`,
    chest:     `${_R}/DACF9B1ACBE8687B6B31ABC0CF295301120D7A67/1634563.png`,
    hands:     `${_R}/A5DD0D661970F02CC26D04B510C7C94259B99520/1634564.png`,
    legs:      `${_R}/EA9294557C175A43567906721E43962EC4B12D34/1634566.png`,
    feet:      `${_R}/E895D40AE0D1A500FFFDB955C27A98FF687AA4C1/1634562.png`,
  },
};

export const PROFESSION_CONCEPT_ART = {
  Elementalist: `${_WK}/5/5e/Elementalist_04_concept_art.png`,
  Mesmer:       `${_WK}/4/4a/Mesmer_04_concept_art.png`,
  Necromancer:  `${_WK}/4/43/Necromancer_04_concept_art.png`,
  Guardian:     `${_WK}/8/88/Guardian_04_concept_art.png`,
  Warrior:      `${_WK}/5/56/Warrior_04_concept_art.png`,
  Ranger:       `${_WK}/f/f5/Ranger_04_concept_art.png`,
  Thief:        `${_WK}/3/35/Thief_04_concept_art.png`,
  Engineer:     `${_WK}/e/e5/Engineer_04_concept_art.png`,
  Revenant:     `${_WK}/1/18/Revenant_02_concept_art.jpg`,
};

// Base HP at level 80 EXCLUDING base vitality contribution.
// Formula: totalHP = baseHP + (Vitality * 10), where base Vitality = 1000.
// High (9212): Warrior, Necromancer → 9212 + 10000 = 19212
// Medium (5922): Revenant, Engineer, Ranger, Mesmer → 5922 + 10000 = 15922
// Low (1645): Guardian, Thief, Elementalist → 1645 + 10000 = 11645
export const PROFESSION_BASE_HP = {
  Warrior: 9212, Berserker: 9212, Spellbreaker: 9212, Bladesworn: 9212, Paragon: 9212,
  Necromancer: 9212, Reaper: 9212, Scourge: 9212, Harbinger: 9212,
  Revenant: 5922, Herald: 5922, Renegade: 5922, Vindicator: 5922,
  Engineer: 5922, Scrapper: 5922, Holosmith: 5922, Mechanist: 5922,
  Ranger: 5922, Druid: 5922, Soulbeast: 5922, Untamed: 5922,
  Mesmer: 5922, Chronomancer: 5922, Mirage: 5922, Virtuoso: 5922,
  Guardian: 1645, Dragonhunter: 1645, Firebrand: 1645, Willbender: 1645,
  Thief: 1645, Daredevil: 1645, Deadeye: 1645, Specter: 1645, Antiquary: 1645,
  Elementalist: 1645, Tempest: 1645, Weaver: 1645, Catalyst: 1645,
};

// Attributes panel stat display order — matches in-game stat doll (issue #230).
// Power, Toughness, Vitality come first; Precision/Crit Chance follows after Health.
// Row keys in display order. ConditionDamage shares a row with HealingPower (right cell).
export const STAT_DISPLAY_KEYS = [
  "Power", "Toughness", "Vitality", "Precision",
  "Ferocity", "ConditionDamage", "Expertise", "Concentration",
];

export const ANTIQUARY_OFFENSIVE_ARTIFACTS = [
  76582,  // Metal Legion Guitar
  76550,  // Forged Surfer Dash
  77288,  // Mistburn Mortar
  77192,  // Summon Kryptis Turret
];
export const ANTIQUARY_DEFENSIVE_ARTIFACTS = [
  76702,  // Exalted Hammer
  76816,  // Chak Shield
  76800,  // Holo-Dancer Decoy
  76733,  // Zephyrite Sun Crystal (non-F2 slots use variant 78309 instead)
];
// Prolific Plunderer (trait 2346, tier 1): grants an additional artifact slot (F4) on each draw.
export const ANTIQUARY_PROLIFIC_PLUNDERER_TRAIT_ID = 2346;

// Ranger F1–F3 skills are pet-family-dependent. The GW2 API does not expose pet families,
// and all Ranger Profession_1–3 skills are tagged spec=55 in the API even though they apply
// to Core Ranger, Druid, and Untamed as well. This map provides the authoritative lookup.
// Keys are pet IDs; values are {p1, p2, p3} skill IDs for Profession_1/2/3 (F1/F2/F3).
// p3 is archetype-based (Ferocious/Stout/Deadly/Versatile/Supportive) — same within a family.
// p4 (Eternal Bond 59554) is Soulbeast-only and handled separately via eliteSpecId check.
// F3 (Beast skill) is determined by each pet's individual archetype, not family.
// Archetype → F3 skill: Stout=45797, Deadly=40588, Versatile=43375, Ferocious=40729, Supportive=44626
// F1/F2 are shared per family (from Ranger profession API), except newer pets with unique IDs.
export const RANGER_PET_FAMILY_SKILLS = new Map([
  // === Avian (p1: Swoop 44991, p2: 42042) ===
  [44, { p1: 44991, p2: 42042, p3: 40588 }],  // Hawk — Deadly
  [10, { p1: 44991, p2: 42042, p3: 43375 }],  // Raven — Versatile
  [32, { p1: 44991, p2: 42042, p3: 43375 }],  // White Raven — Versatile
  [30, { p1: 44991, p2: 42042, p3: 44626 }],  // Owl — Supportive
  [31, { p1: 44991, p2: 42042, p3: 40729 }],  // Eagle — Ferocious
  [72, { p1: 79203, p2: 78091, p3: 43375 }],  // Raptor Swiftwing (newer) — Versatile
  // === Ursine/Bear (p1: Bite 43136, p2: 43060) ===
  [23, { p1: 43136, p2: 43060, p3: 45797 }],  // Black Bear — Stout
  [20, { p1: 43136, p2: 43060, p3: 40588 }],  // Murellow — Deadly
  [24, { p1: 43136, p2: 43060, p3: 43375 }],  // Polar Bear — Versatile
  [25, { p1: 43136, p2: 43060, p3: 40729 }],  // Arctodus — Ferocious
  [5,  { p1: 43136, p2: 43060, p3: 44626 }],  // Brown Bear — Supportive
  // === Canine (p1: Crippling Leap 43726, p2: 42894) ===
  [8,  { p1: 43726, p2: 42894, p3: 45797 }],  // Alpine Wolf — Stout
  [29, { p1: 43726, p2: 42894, p3: 40588 }],  // Wolf — Deadly
  [4,  { p1: 43726, p2: 42894, p3: 43375 }],  // Krytan Drakehound — Versatile
  [28, { p1: 43726, p2: 42894, p3: 40729 }],  // Hyena — Ferocious
  [22, { p1: 43726, p2: 42894, p3: 44626 }],  // Fern Hound — Supportive
  // === Devourer (p1: Tail Lash 43068, p2: 41461) ===
  [6,  { p1: 43068, p2: 41461, p3: 40588 }],  // Carrion Devourer — Deadly
  [26, { p1: 43068, p2: 41461, p3: 43375 }],  // Whiptail Devourer — Versatile
  [27, { p1: 43068, p2: 41461, p3: 40729 }],  // Lashtail Devourer — Ferocious
  // === Drake (p1: Chomp 41537, p2: 41575) ===
  [18, { p1: 41537, p2: 41575, p3: 45797 }],  // Ice Drake — Stout
  [7,  { p1: 41537, p2: 41575, p3: 40588 }],  // Salamander Drake — Deadly
  [45, { p1: 41537, p2: 41575, p3: 43375 }],  // Reef Drake — Versatile
  [19, { p1: 41537, p2: 41575, p3: 40729 }],  // River Drake — Ferocious
  [12, { p1: 41537, p2: 41575, p3: 44626 }],  // Marsh Drake — Supportive
  // === Feline (p1: Bite 40625, p2: 44514) ===
  [9,  { p1: 40625, p2: 44514, p3: 45797 }],  // Snow Leopard — Stout
  [3,  { p1: 40625, p2: 44514, p3: 40588 }],  // Lynx — Deadly
  [11, { p1: 40625, p2: 44514, p3: 43375 }],  // Jaguar — Versatile
  [54, { p1: 40625, p2: 44514, p3: 43375 }],  // Cheetah — Versatile
  [47, { p1: 40625, p2: 44514, p3: 40729 }],  // Tiger — Ferocious
  [55, { p1: 40625, p2: 44514, p3: 40729 }],  // Sand Lion — Ferocious
  [1,  { p1: 40625, p2: 44514, p3: 44626 }],  // Jungle Stalker — Supportive
  [63, { p1: 40625, p2: 67382, p3: 45797 }],  // White Tiger — Stout, unique F2: Phase Pounce
  [70, { p1: 73733, p2: 73938, p3: 40729 }],  // Warclaw (newer) — Ferocious, unique F1/F2
  // === Jellyfish/aquatic (p1: Healing Cloud 43186, p2: 41837) ===
  [41, { p1: 43186, p2: 41837, p3: 40588 }],  // Blue Jellyfish — Deadly
  [43, { p1: 43186, p2: 41837, p3: 40588 }],  // Rainbow Jellyfish — Deadly
  [42, { p1: 43186, p2: 41837, p3: 43375 }],  // Red Jellyfish — Versatile
  // === Moa (p1: Harmonic Cry 44617, p2: 43548) ===
  [13, { p1: 44617, p2: 43548, p3: 45797 }],  // Blue Moa — Stout
  [15, { p1: 44617, p2: 43548, p3: 43375 }],  // Pink Moa — Versatile
  [16, { p1: 44617, p2: 43548, p3: 43375 }],  // Black Moa — Versatile
  [17, { p1: 44617, p2: 43548, p3: 40729 }],  // Red Moa — Ferocious
  [14, { p1: 44617, p2: 43548, p3: 44626 }],  // White Moa — Supportive
  // === Porcine (p1: Maul 41406, p2: 46432) ===
  [38, { p1: 41406, p2: 46432, p3: 45797 }],  // Siamoth — Stout
  [37, { p1: 41406, p2: 46432, p3: 40588 }],  // Warthog — Deadly
  [2,  { p1: 41406, p2: 46432, p3: 43375 }],  // Boar — Versatile
  [39, { p1: 41406, p2: 46432, p3: 40729 }],  // Pig — Ferocious
  [64, { p1: 0,     p2: 64882, p3: 44626 }],  // Wallow (newer) — Supportive; F1 "Vampiric Bite" missing from API
  // === Spider (p1: Entangling Web 44097, p2: 43671) ===
  [33, { p1: 44097, p2: 43671, p3: 40588 }],  // Forest Spider — Deadly
  [34, { p1: 44097, p2: 43671, p3: 43375 }],  // Jungle Spider — Versatile
  [36, { p1: 44097, p2: 43671, p3: 43375 }],  // Black Widow Spider — Versatile
  [35, { p1: 44097, p2: 43671, p3: 40729 }],  // Cave Spider — Ferocious
  // === Wyvern (p1: Tail Lash 46386, p2: Wing Buffet 41908) ===
  [48, { p1: 46386, p2: 41908, p3: 43375 }],  // Electric Wyvern — Versatile
  [51, { p1: 46386, p2: 41908, p3: 40588 }],  // Fire Wyvern — Deadly
  // === Unique pets ===
  [40, { p1: 42717, p2: 44885, p3: 45797 }],  // Armor Fish — Stout
  [21, { p1: 42797, p2: 44360, p3: 40588 }],  // Shark — Deadly
  [52, { p1: 41206, p2: 45479, p3: 40588 }],  // Bristleback — Deadly
  [61, { p1: 44384, p2: 40111, p3: 40588 }],  // Fanged Iboga — Deadly
  [69, { p1: 72851, p2: 72636, p3: 40588 }],  // Spinegazer (newer) — Deadly
  [71, { p1: 75771, p2: 75814, p3: 40588 }],  // Janthiri Bee (newer) — Deadly
  [67, { p1: 71282, p2: 70889, p3: 43375 }],  // Aether Hunter (newer) — Versatile
  [46, { p1: 42907, p2: 40255, p3: 40729 }],  // Smokescale — Ferocious
  [59, { p1: 41524, p2: 45743, p3: 40729 }],  // Rock Gazelle — Ferocious
  [68, { p1: 71499, p2: 71546, p3: 40729 }],  // Sky-Chak Striker (newer) — Ferocious
  [65, { p1: 64038, p2: 41908, p3: 40729 }],  // Phoenix (newer) — Ferocious
  [57, { p1: 43788, p2: 43701, p3: 44626 }],  // Jacaranda — Supportive
  [66, { p1: 64699, p2: 66258, p3: 44626 }],  // Siege Turtle (newer) — Supportive
]);

// Bundled boon/condition icons (gw2-class-icons SVGs); fallback when fact.icon is absent.
export const BOON_CONDITION_ICONS = {
  // Boons
  Aegis: boon_aegis,
  Alacrity: boon_alacrity,
  Fury: boon_fury,
  Might: boon_might,
  Protection: boon_protection,
  Quickness: boon_quickness,
  Regeneration: boon_regeneration,
  Resistance: boon_resistance,
  Resolution: boon_resolution,
  Stability: boon_stability,
  Swiftness: boon_swiftness,
  Vigor: boon_vigor,
  // Conditions
  Bleeding: cond_bleeding,
  Blind: cond_blind,
  Burning: cond_burning,
  Chilled: cond_chilled,
  Confusion: cond_confusion,
  Crippled: cond_crippled,
  Fear: cond_fear,
  Immobile: cond_immobile,
  Poison: cond_poison,
  Slow: cond_slow,
  Taunt: cond_taunt,
  Torment: cond_torment,
  Vulnerability: cond_vulnerability,
  Weakness: cond_weakness,
  Blinded: cond_blind,
  Poisoned: cond_poison,
  // Wiki spelling variants of standard conditions
  Cripple: cond_crippled,
  Chill: cond_chilled,
  Immobilize: cond_immobile,
  Immobilized: cond_immobile,
};

// Selectable icons for comp build categories ("tags"). Sourced from the EWW Discord
// guild's custom role/boon emoji — the same icons used on raid signups — but downloaded
// into public/img/tags/ and referenced by relative path so they render natively without
// hotlinking Discord's CDN. The path "img/tags/<key>.png" resolves identically in the
// desktop renderer and the published SPA (both use base "./" + publicDir public).
// The Discord emoji IDs (for the plaintext export) live in src/main/discordEmoji.js.
// Order is roles → boons → markers for the picker grid.
export const COMP_TAG_ICONS = [
  { name: "Strips",    url: "img/tags/strips.png" },
  { name: "Utility",   url: "img/tags/utility.png" },
  { name: "Stability", url: "img/tags/stability.png" },
  { name: "Might",     url: "img/tags/might.png" },
  { name: "Regen",     url: "img/tags/regen.png" },
];

// Assumed boon stat effects (per GW2 wiki, level 80)
export const MIGHT_MAX_STACKS = 25;
export const STABILITY_MAX_STACKS = 25;

export const BOON_DISPLAY_ORDER = [
  "Aegis", "Alacrity", "Fury", "Might", "Protection", "Quickness",
  "Regeneration", "Resistance", "Resolution", "Stability", "Swiftness", "Vigor",
];

// Damaging conditions first, then soft CC / debuffs. Must stay in sync with
// CONDITION_DISPLAY_ORDER in packages/gw2-data/src/engine/constants.js.
export const CONDITION_DISPLAY_ORDER = [
  "Bleeding", "Burning", "Confusion", "Poisoned", "Torment",
  "Blinded", "Chilled", "Crippled", "Fear", "Immobile", "Slow",
  "Taunt", "Vulnerability", "Weakness",
];

// Combo field type display colors — bg and text pairs matching the mockup
export const COMBO_FIELD_COLORS = {
  Fire:      { bg: "#5a3a2a", text: "#f96", border: "#7a5a3a", emoji: "\ud83d\udd25" },
  Water:     { bg: "#2a3a5a", text: "#6af", border: "#3a5a7a", emoji: "\ud83d\udca7" },
  Light:     { bg: "#5a5a3a", text: "#ee8", border: "#7a7a5a", emoji: "\u2728" },
  Dark:      { bg: "#3a2a3a", text: "#c8a", border: "#5a3a5a", emoji: "\ud83c\udf11" },
  Ethereal:  { bg: "#3a3a5a", text: "#aaf", border: "#5a5a7a", emoji: "\ud83d\udd2e" },
  Ice:       { bg: "#2a4a5a", text: "#8de", border: "#3a6a7a", emoji: "\u2744\ufe0f" },
  Lightning: { bg: "#5a5a2a", text: "#ee6", border: "#7a7a3a", emoji: "\u26a1" },
  Smoke:     { bg: "#3a3a3a", text: "#aaa", border: "#5a5a5a", emoji: "\ud83d\udca8" },
  Poison:    { bg: "#2a4a2a", text: "#8d8", border: "#3a6a3a", emoji: "\u2620\ufe0f" },
};

export const COMBO_FIELD_DISPLAY_ORDER = [
  "Fire", "Water", "Light", "Dark", "Ethereal", "Ice", "Lightning", "Smoke", "Poison",
];

// Combo finisher type display colors
export const COMBO_FINISHER_COLORS = {
  Blast:      { bg: "#4a3a5a", text: "#c8f", border: "#6a5a7a", emoji: "\ud83d\udca5" },
  Whirl:      { bg: "#3a4a4a", text: "#8dd", border: "#5a6a6a", emoji: "\ud83c\udf00" },
  Leap:       { bg: "#4a4a3a", text: "#dd8", border: "#6a6a5a", emoji: "\ud83e\uddb6" },
  Projectile: { bg: "#4a3a3a", text: "#d88", border: "#6a5a5a", emoji: "\u27a1\ufe0f" },
};

export const COMBO_FINISHER_DISPLAY_ORDER = ["Blast", "Whirl", "Leap", "Projectile"];

// Crowd control pills in party coverage (#354). Display order lives in crowd-control.js.
export const CC_COLORS = {
  Stun:      { text: "#e8c860", emoji: "💫" },
  Daze:      { text: "#c8a8f0", emoji: "😵" },
  Knockdown: { text: "#e89060", emoji: "⬇️" },
  Knockback: { text: "#e87070", emoji: "⬅️" },
  Launch:    { text: "#f0a050", emoji: "🚀" },
  Pull:      { text: "#70b8e8", emoji: "🪝" },
  Float:     { text: "#88d8e8", emoji: "🫧" },
  Sink:      { text: "#5890c8", emoji: "⚓" },
  Fear:      { text: "#b070d0", emoji: "😱" },
  Taunt:     { text: "#e05050", emoji: "😠" },
};

// Fallback icons keyed by GW2 API fact type, for facts missing fact.icon.
// Icons sourced from render.guildwars2.com via /v2/skills API responses.
export const FACT_TYPE_ICONS = {
  Damage:              `${_RW}/61AA4919C4A7990903241B680A69530121E994C7/156657.png`,
  Range:               `${_RW}/0AAB34BEB1C9F4A25EC612DDBEACF3E20B2810FA/156666.png`,
  Number:              `${_RW}/BBE8191A494B0352259C10EADFDACCE177E6DA5B/1770208.png`,
  Duration:            `${_RW}/7B2193ACCF77E56C13E608191B082D68AA0FAA71/156659.png`,
  Time:                `${_RW}/7B2193ACCF77E56C13E608191B082D68AA0FAA71/156659.png`,
  Recharge:            `${_RW}/D767B963D120F077C3B163A05DC05A7317D7DB70/156651.png`,
  Radius:              `${_RW}/B0CD8077991E4FB1622D2930337ED7F9B54211D5/156665.png`,
  Distance:            `${_RW}/B0CD8077991E4FB1622D2930337ED7F9B54211D5/156665.png`,
  StunBreak:           `${_RW}/DCF0719729165FD8910E034CA4E0780F90582D15/156654.png`,
  Unblockable:         `${_RW}/9352ED3244417304995F26CB01AE76BB7E547052/156661.png`,
  AttributeAdjust:     `${_RW}/D4347C52157B040943051D7E09DEAD7AF63D4378/156662.png`,
  AttributeConversion: `${_RW}/D4347C52157B040943051D7E09DEAD7AF63D4378/156662.png`,
  ComboFinisher:       `${_RW}/A513F3653D33FBA4220D2D307799F8A327A36A3B/156656.png`,
  ComboField:          `${_RW}/59E0DB6A699810641C959926ADFEF73E08CC255B/156655.png`,
  Percent:             `${_RW}/0AAB34BEB1C9F4A25EC612DDBEACF3E20B2810FA/156666.png`,
  // Generic fallback for Buff/condition types with unknown status names
  Buff:                `${_RW}/2FA9DF9D6BC17839BBEA14723F1C53D645DDB5E1/102852.png`,
  ApplyBuffCondition:  `${_RW}/2FA9DF9D6BC17839BBEA14723F1C53D645DDB5E1/102852.png`,
  PrefixedBuff:        `${_RW}/2FA9DF9D6BC17839BBEA14723F1C53D645DDB5E1/102852.png`,
};
