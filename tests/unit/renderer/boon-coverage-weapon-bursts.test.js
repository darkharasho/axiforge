"use strict";

/**
 * Weapon-specific profession skills (Warrior bursts, Spellbreaker/Berserker
 * variants) are typed "Profession" with a weaponType. Boon coverage counted
 * every one of them regardless of the equipped weapons, so a mace/warhorn
 * Warrior listed Arcing Slice (greatsword burst) as a Fury source.
 */
const { computeBoons } = require("../../../src/renderer/modules/engine-bridge");

const buff = (status) => ({ type: "Buff", text: "Apply Buff/Condition", status, duration: 5, apply_count: 1 });

const ARCING_SLICE = {
  id: 14375, name: "Arcing Slice", type: "Profession", slot: "Profession_1", weaponType: "Greatsword", specialization: 0,
  description: "Burst. Slice in an arc. Gain fury.", facts: [buff("Fury")],
};
const SKULL_CRACK = {
  id: 14414, name: "Skull Crack", type: "Profession", slot: "Profession_1", weaponType: "Mace", specialization: 0,
  description: "Burst. Smash your foe's head. Gain might.", facts: [buff("Might")],
};
// Antiquary artifacts carry pseudo weapon types that are never equipped.
const EXALTED_HAMMER = {
  id: 76702, name: "Exalted Hammer", type: "Profession", slot: "Weapon_2", weaponType: "LargeBundle", specialization: 0,
  description: "Grant protection to allies.", facts: [buff("Protection")],
};
const SKILLS = [ARCING_SLICE, SKULL_CRACK, EXALTED_HAMMER];

function makeState(weapons) {
  return {
    editor: { profession: "Warrior", gameMode: "wvw", specializations: [], skills: {}, equipment: { weapons } },
    activeCatalog: {
      skills: SKILLS,
      traitById: new Map(),
      skillById: new Map(SKILLS.map((s) => [s.id, s])),
      specializationById: new Map(),
    },
    upgradeCatalog: {},
  };
}

const names = (boons) => boons.flatMap((b) => b.sources.map((s) => s.name));

describe("boon coverage — weapon-specific profession skills", () => {
  test("a burst for an unequipped weapon is not counted", () => {
    const { boons } = computeBoons(makeState({ mainhand1: "mace", offhand1: "warhorn" }));
    expect(names(boons)).not.toContain("Arcing Slice");
    expect(names(boons)).toContain("Skull Crack");
  });

  test("the burst counts once its weapon is equipped (any set)", () => {
    const { boons } = computeBoons(makeState({ mainhand1: "mace", mainhand2: "greatsword" }));
    expect(names(boons)).toEqual(expect.arrayContaining(["Arcing Slice", "Skull Crack"]));
  });

  test("pseudo weapon types are not weapon-gated", () => {
    const { boons } = computeBoons(makeState({ mainhand1: "mace" }));
    expect(names(boons)).toContain("Exalted Hammer");
  });
});

/**
 * Core bursts list one boon fact per adrenaline level (Arcing Slice: Fury 8s,
 * 12s, 16s), and each tier showed up as its own source. Spellbreaker's
 * single-level bursts replace the core ones, yet both were counted.
 */
describe("boon coverage — burst adrenaline tiers", () => {
  const SPELLBREAKER = 61;
  const fury = (duration) => ({ type: "Buff", text: "Apply Buff/Condition", status: "Fury", duration, apply_count: 1 });
  const desc = "Burst. Deliver a circular attack to foes around you, and gain fury.";
  const CORE = {
    id: 14375, name: "Arcing Slice", type: "Profession", slot: "Profession_1", weaponType: "Greatsword",
    specialization: 0, categories: ["Burst"], description: desc, facts: [fury(8), fury(12), fury(16)],
  };
  // The API ships a second copy of the core burst with the same facts.
  const CORE_COPY = { ...CORE, id: 14545 };
  const SB = { ...CORE, id: 42707, specialization: SPELLBREAKER, facts: [fury(8)] };
  const ALL = [CORE, CORE_COPY, SB];

  function makeTierState(specializations) {
    return {
      editor: { profession: "Warrior", gameMode: "wvw", specializations, skills: {}, equipment: { weapons: { mainhand1: "greatsword" } } },
      activeCatalog: {
        skills: ALL,
        traitById: new Map(),
        skillById: new Map(ALL.map((s) => [s.id, s])),
        specializationById: new Map([[SPELLBREAKER, { id: SPELLBREAKER, elite: true, minorTraits: [] }]]),
      },
      upgradeCatalog: {},
    };
  }
  const furySources = (state) => computeBoons(state).boons.find((b) => b.name === "Fury").sources;

  test("a tiered burst is one source at its full-adrenaline duration", () => {
    const sources = furySources(makeTierState([]));
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ name: "Arcing Slice", duration: 16 });
  });

  test("Spellbreaker's burst replaces the core one", () => {
    const sources = furySources(makeTierState([{ specializationId: SPELLBREAKER, majorChoices: {} }]));
    expect(sources).toHaveLength(1);
    expect(sources[0]).toMatchObject({ name: "Arcing Slice", duration: 8 });
  });
});
