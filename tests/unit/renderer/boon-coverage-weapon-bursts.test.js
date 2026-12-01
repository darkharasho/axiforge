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
