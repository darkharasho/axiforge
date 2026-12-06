"use strict";

// Conditional buff toggles (#359): Hunter's Tactics (Ranger Skirmishing minor 1068)
// and Relic of Mistburn are opt-in crit, not always-on.
const {
  getActiveConditionalToggleDefs, computeToggleCritModifier, computePassiveCritModifier, computeStats,
} = require("../../../src/renderer/modules/engine-bridge");
const { state } = require("../../../src/renderer/modules/state");

const SKIRMISHING = 30;

function setBuild({ skirmishing = true, relic = "", gameMode = "pve" } = {}) {
  state.editor = {
    profession: "Ranger",
    gameMode,
    equipment: { slots: {}, weapons: {}, relic },
    specializations: skirmishing ? [{ specializationId: SKIRMISHING, majorChoices: {} }] : [],
    skills: { healId: 0, utilityIds: [0, 0, 0], eliteId: 0 },
  };
  state.activeCatalog = {
    traitById: new Map([[1068, {
      id: 1068, name: "Hunter's Tactics", specialization: SKIRMISHING, slot: "Minor",
      facts: [
        { type: "Percent", text: "Damage Increase", percent: 10 },
        { type: "Percent", text: "Critical Chance Increase", percent: 10 },
      ],
    }]]),
    skillById: new Map(),
    specializationById: new Map([[SKIRMISHING, { minorTraits: [1068] }]]),
  };
  state.upgradeCatalog = null;
}

afterEach(() => { state.activeCatalog = null; });

test("Hunter's Tactics is offered as a toggle and no longer counts as passive crit", () => {
  setBuild();
  expect(getActiveConditionalToggleDefs(state).map((d) => d.key)).toEqual(["huntersTactics"]);
  expect(computePassiveCritModifier(state)).toBe(0);
  expect(computeToggleCritModifier(state, {})).toBe(0);
  expect(computeToggleCritModifier(state, { huntersTactics: 1 })).toBe(10);
});

test("toggle-on crit matches the engine total", () => {
  setBuild();
  const off = computeStats(state).derived.critChance;
  const on = computeStats(state, null, null, null, { huntersTactics: 1 }).derived.critChance;
  expect(on - off).toBeCloseTo(10, 5);
});

test("Relic of Mistburn is offered only while equipped, 10% PvE / 5% WvW", () => {
  setBuild({ skirmishing: false });
  expect(getActiveConditionalToggleDefs(state)).toEqual([]);
  expect(computeToggleCritModifier(state, { relicMistburn: 1 })).toBe(0);

  setBuild({ skirmishing: false, relic: "Relic of Mistburn" });
  expect(getActiveConditionalToggleDefs(state).map((d) => d.key)).toEqual(["relicMistburn"]);
  expect(computeToggleCritModifier(state, { relicMistburn: 1 })).toBe(10);

  setBuild({ skirmishing: false, relic: "Relic of Mistburn", gameMode: "wvw" });
  expect(computeToggleCritModifier(state, { relicMistburn: 1 })).toBe(5);
});
