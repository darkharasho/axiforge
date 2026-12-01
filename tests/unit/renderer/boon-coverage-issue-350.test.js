"use strict";

/**
 * #350 — party coverage on a Revenant/Vindicator + Warrior comp:
 *  1. Inspiring Reinforcement (Legendary Dwarf utility) was missing from
 *     Stability when the Dwarf sat in the second legend slot: only the active
 *     legend's skills were counted.
 *  2. Roaring Reveille's Resistance on Call of Valor was classed self-only, so
 *     the line showed no ally Resistance source.
 *  3. Imperial Impact was listed without its grandmaster trait (Vassals of the
 *     Empire): the catalog types every elite-major trait skill "Profession", so
 *     all three Vindicator dodge variants were counted whenever Vindicator was on.
 */
const { computeBoons } = require("../../../src/renderer/modules/engine-bridge");

const stab = (dur = 3) => ({ type: "Buff", text: "Apply Buff/Condition", status: "Stability", duration: dur, apply_count: 1 });

describe("#350 Revenant: both legends' skills count", () => {
  const ALLIANCE_HEAL = { id: 62719, name: "Selfless Amalgam", type: "Heal", slot: "Heal", description: "Heal yourself.", facts: [] };
  const INSPIRING_REINFORCEMENT = {
    id: 28516, name: "Inspiring Reinforcement", type: "Utility", slot: "Utility",
    description: "Legendary Dwarf. Create a stone road that damages and weakens foes as it's created. Once it's created it will pulse, granting stability to allies.",
    facts: [stab()],
  };
  const DWARF_HEAL = { id: 27372, name: "Soothing Stone", type: "Heal", slot: "Heal", description: "Heal yourself.", facts: [] };
  const LEGENDS = [
    { id: "Legend7", heal: 62719, utilities: [], elite: 0, swap: 62749 },
    { id: "Legend3", heal: 27372, utilities: [28516], elite: 0, swap: 28419 },
  ];
  const SKILLS = [ALLIANCE_HEAL, INSPIRING_REINFORCEMENT, DWARF_HEAL];

  function makeState(activeLegendSlot) {
    return {
      editor: {
        profession: "Revenant",
        gameMode: "wvw",
        specializations: [],
        selectedLegends: ["Legend7", "Legend3"],
        activeLegendSlot,
        // The bar only ever holds the active legend's skills.
        skills: activeLegendSlot === 0
          ? { healId: 62719, utilityIds: [0, 0, 0], eliteId: 0 }
          : { healId: 27372, utilityIds: [28516, 0, 0], eliteId: 0 },
        equipment: { weapons: {} },
      },
      activeCatalog: {
        skills: SKILLS,
        legends: LEGENDS,
        legendById: new Map(LEGENDS.map((l) => [l.id, l])),
        traitById: new Map(),
        skillById: new Map(SKILLS.map((s) => [s.id, s])),
        specializationById: new Map(),
      },
      upgradeCatalog: {},
    };
  }

  test("the inactive legend's utilities are counted", () => {
    const { boons } = computeBoons(makeState(0));
    const stability = boons.find((b) => b.name === "Stability");
    expect(stability).toBeDefined();
    expect(stability.sources.map((s) => s.name)).toEqual(["Inspiring Reinforcement"]);
    expect(stability.hasAllySource).toBe(true);
  });

  test("a skill is not counted twice when its legend is active", () => {
    const { boons } = computeBoons(makeState(1));
    expect(boons.find((b) => b.name === "Stability").sources).toHaveLength(1);
  });
});

describe("#350 Warrior: Roaring Reveille's traited boons reach allies", () => {
  const ROARING_REVEILLE = 1471;
  const CALL_OF_VALOR = {
    id: 14394, name: "Call of Valor", type: "Weapon", slot: "Weapon_5", weaponType: "Warhorn",
    description: "Removes conditions from allies and grants them vigor. Affected targets also gain barrier.",
    facts: [{ type: "Buff", text: "Apply Buff/Condition", status: "Vigor", duration: 5, apply_count: 1 }],
    traitedFacts: [{ type: "Buff", text: "Apply Buff/Condition", status: "Resistance", duration: 3, apply_count: 1, requires_trait: ROARING_REVEILLE }],
  };

  function makeState(majorChoices) {
    return {
      editor: {
        profession: "Warrior",
        gameMode: "wvw",
        specializations: [{ specializationId: 11, majorChoices }],
        skills: {},
        equipment: { weapons: { offhand1: "warhorn" } },
      },
      activeCatalog: {
        skills: [],
        traitById: new Map([[ROARING_REVEILLE, { id: ROARING_REVEILLE, name: "Roaring Reveille", description: "Warhorn skills apply additional boons.", facts: [] }]]),
        skillById: new Map(),
        specializationById: new Map([[11, { id: 11, minorTraits: [] }]]),
      },
      upgradeCatalog: {},
    };
  }

  test("Call of Valor's traited Resistance is ally-targeted", () => {
    const { boons } = computeBoons(makeState({ 1: ROARING_REVEILLE }), [CALL_OF_VALOR]);
    const resistance = boons.find((b) => b.name === "Resistance");
    expect(resistance).toBeDefined();
    expect(resistance.sources.find((s) => s.name === "Call of Valor").isAlly).toBe(true);
  });

  test("no Resistance without the trait", () => {
    const { boons } = computeBoons(makeState({}), [CALL_OF_VALOR]);
    expect(boons.find((b) => b.name === "Resistance")).toBeUndefined();
  });
});

describe("#350 Vindicator: trait-granted dodge variants need their trait", () => {
  const VINDICATOR = 69;
  const VASSALS_OF_THE_EMPIRE = 2243;
  const FORERUNNER_OF_DEATH = 2259;
  const mk = (id, name, boon) => ({
    id, name, type: "Profession", slot: "", specialization: VINDICATOR,
    description: "Drop from above, delivering a powerful attack to enemies while granting boons to allies.",
    facts: [{ type: "Buff", text: "Apply Buff/Condition", status: boon, duration: 5, apply_count: 1 }],
  });
  const IMPERIAL_IMPACT = mk(62859, "Imperial Impact", "Protection");
  const DEATH_DROP = mk(62693, "Death Drop", "Fury");
  // A minor-trait mechanic skill must keep showing up on its own.
  const ENERGY_MELD = { ...mk(62757, "Energy Meld", "Vigor"), slot: "Profession_2" };
  const SKILLS = [IMPERIAL_IMPACT, DEATH_DROP, ENERGY_MELD];
  const TRAITS = [
    { id: VASSALS_OF_THE_EMPIRE, slot: "Major", specialization: VINDICATOR, traitSkillIds: [62859], facts: [] },
    { id: FORERUNNER_OF_DEATH, slot: "Major", specialization: VINDICATOR, traitSkillIds: [62693], facts: [] },
    { id: 2262, slot: "Minor", specialization: VINDICATOR, traitSkillIds: [62757], facts: [] },
  ];

  function makeState(majorChoices) {
    return {
      editor: {
        profession: "Revenant",
        gameMode: "wvw",
        specializations: [{ specializationId: VINDICATOR, majorChoices }],
        skills: {},
        equipment: { weapons: {} },
      },
      activeCatalog: {
        skills: SKILLS,
        traits: TRAITS,
        traitById: new Map(TRAITS.map((t) => [t.id, t])),
        skillById: new Map(SKILLS.map((s) => [s.id, s])),
        specializationById: new Map([[VINDICATOR, { id: VINDICATOR, elite: true, minorTraits: [2262] }]]),
      },
      upgradeCatalog: {},
    };
  }

  const names = (boons) => boons.flatMap((b) => b.sources.map((s) => s.name));

  test("only the selected grandmaster's dodge is counted", () => {
    const { boons } = computeBoons(makeState({ 3: FORERUNNER_OF_DEATH }));
    expect(names(boons)).toContain("Death Drop");
    expect(names(boons)).not.toContain("Imperial Impact");
  });

  test("Imperial Impact counts with Vassals of the Empire", () => {
    const { boons } = computeBoons(makeState({ 3: VASSALS_OF_THE_EMPIRE }));
    expect(names(boons)).toContain("Imperial Impact");
    expect(names(boons)).not.toContain("Death Drop");
  });

  test("minor-trait mechanic skills are unaffected", () => {
    const { boons } = computeBoons(makeState({}));
    expect(names(boons)).toEqual(["Energy Meld"]);
  });
});
