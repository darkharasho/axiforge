"use strict";

/**
 * Trait-added boons on skills with a WvW/PvP split (Discord reports, 2027-01-01):
 *  - Roaring Reveille: Call of Valor (Warhorn 5) showed no Resistance.
 *  - Doubled Standards: Banner of Tactics, Banner of Discipline and Battle
 *    Standard showed no Resolution.
 *  - Windborne Notes: Hunter's Call and Call of the Wild showed no Regeneration.
 *
 * The first two had the API's traited facts, but the tooltip skipped traited
 * facts whenever the skill's facts came from a WvW/PvP split. Every working
 * case (Charge, Banner of Strength/Defense) simply had no split. Windborne
 * Notes has no traited facts in the API at all; the catalog now supplies them.
 */

const { resolveEntityFacts } = require("../../../src/renderer/modules/detail-panel");
const { state } = require("../../../src/renderer/modules/state");
const { analyzeBoons } = require("@axiapps/gw2-data/engine");
const { _applyTraitWeaponSkillBuffs } = require("../../../src/main/gw2Data/catalog");

const buff = (status, duration, extra = {}) => ({ type: "Buff", text: status, status, duration, apply_count: 1, ...extra });

// API traited facts, verbatim shapes from /v2/skills.
const RR = 1471;
const DS = 1484;
const WN = 964;

const ROARING_REVEILLE = {
  id: RR, name: "Roaring Reveille", facts: [buff("Fury", 5), buff("Resistance", 3)],
  wvwFacts: [buff("Fury", 5), buff("Resistance", 3)],
};
const DOUBLED_STANDARDS = { id: DS, name: "Doubled Standards", facts: [buff("Resolution", 5)] };
const WINDBORNE_NOTES = {
  id: WN, name: "Windborne Notes",
  facts: [{ type: "AttributeAdjust", text: "Healing", value: 157 }, buff("Regeneration", 6)],
  wvwFacts: [{ type: "AttributeAdjust", text: "Healing", value: 157 }, buff("Regeneration", 4)],
};

const CALL_OF_VALOR = {
  id: 14394, name: "Call of Valor", weaponType: "Warhorn",
  description: "Removes conditions from allies and grants them vigor.",
  facts: [{ type: "Recharge", value: 20 }, { type: "Barrier", text: "Barrier" }, buff("Vigor", 10)],
  wvwFacts: [{ type: "Barrier", text: "Barrier" }, buff("Vigor", 10)],
  traitedFacts: [buff("Resistance", 3, { text: "Apply Buff/Condition", requires_trait: RR })],
};

const BANNER_OF_TACTICS = {
  id: 14408, name: "Banner of Tactics",
  facts: [{ type: "Range", value: 600 }, { type: "Recharge", value: 30 }, { type: "Number", text: "Boon Application Interval" },
    buff("Superspeed", 5), buff("Stability", 5), buff("Stability", 3), buff("Resistance", 1)],
  wvwFacts: [buff("Superspeed", 5), buff("Stability", 5, { apply_count: 5 }), buff("Resistance", 1)],
  traitedFacts: [
    buff("Resolution", 5, { requires_trait: DS, overrides: 6 }),
    buff("Resistance", 3, { requires_trait: DS, overrides: 8 }),
  ],
};

const BATTLE_STANDARD = {
  id: 14419, name: "Battle Standard",
  facts: [buff("Might", 12, { apply_count: 2 }), buff("Fury", 6)],
  wvwFacts: [buff("Might", 12, { apply_count: 2 }), buff("Fury", 6)],
  traitedFacts: [
    buff("Resolution", 5, { requires_trait: DS }),
    buff("Might", 18, { apply_count: 2, requires_trait: DS, overrides: 0 }),
  ],
};

function setBuild(gameMode, traitId, traits) {
  state.editor = { gameMode, specializations: [{ majorChoices: { 1: traitId } }] };
  state.activeCatalog = { traitById: new Map(traits.map((t) => [t.id, t])) };
}

afterEach(() => {
  state.editor = { gameMode: "pve", specializations: [] };
  state.activeCatalog = null;
});

const traited = (facts) => facts.filter((f) => f._traitedFact).map((f) => `${f.status} ${f.duration}s`);

describe("trait-added boons show on mode-split skills", () => {
  test("Call of Valor shows Roaring Reveille's Resistance in WvW", () => {
    setBuild("wvw", RR, [ROARING_REVEILLE]);
    expect(traited(resolveEntityFacts(CALL_OF_VALOR))).toEqual(["Resistance 3s"]);
  });

  test("Call of Valor shows Resistance in PvP (falls back to the WvW split)", () => {
    setBuild("pvp", RR, [ROARING_REVEILLE]);
    expect(traited(resolveEntityFacts(CALL_OF_VALOR))).toEqual(["Resistance 3s"]);
  });

  test("no Resistance without the trait", () => {
    setBuild("wvw", 9999, [ROARING_REVEILLE]);
    expect(traited(resolveEntityFacts(CALL_OF_VALOR))).toEqual([]);
  });

  test("Banner of Tactics gains Resolution; its own Resistance keeps the WvW value", () => {
    setBuild("wvw", DS, [DOUBLED_STANDARDS]);
    const facts = resolveEntityFacts(BANNER_OF_TACTICS);
    expect(traited(facts)).toEqual(["Resolution 5s"]);
    expect(facts.find((f) => f.status === "Resistance").duration).toBe(1);
    expect(facts.find((f) => f.status === "Stability").apply_count).toBe(5);
  });

  test("Battle Standard gains Resolution; PvE Might override leaves WvW Might alone", () => {
    setBuild("wvw", DS, [DOUBLED_STANDARDS]);
    const facts = resolveEntityFacts(BATTLE_STANDARD);
    expect(traited(facts)).toEqual(["Resolution 5s"]);
    expect(facts.find((f) => f.status === "Might").duration).toBe(12);
  });

  test("boon coverage counts it in WvW, and PvE overrides don't land on WvW facts", () => {
    const run = (skill, trait) => analyzeBoons([skill], [trait], new Map(), new Set([trait.id]), [], "wvw").boons;
    expect(run(CALL_OF_VALOR, ROARING_REVEILLE).map((b) => b.name)).toContain("Resistance");
    const bs = run(BATTLE_STANDARD, DOUBLED_STANDARDS);
    expect(bs.map((b) => b.name)).toContain("Resolution");
    expect(bs.find((b) => b.name === "Might").sources[0].duration).toBe(12);
  });
});

describe("Windborne Notes: warhorn skills get Regeneration", () => {
  const HUNTERS_CALL = { id: 12620, name: "Hunter's Call", weaponType: "Warhorn", facts: [buff("Vulnerability", 5)], wvwFacts: [buff("Vulnerability", 5)], traitedFacts: [] };
  const CALL_OF_THE_WILD = { id: 12621, name: "Call of the Wild", weaponType: "Warhorn", facts: [buff("Fury", 10)], wvwFacts: [buff("Fury", 10)] };
  const LONGBOW_2 = { id: 12509, name: "Rapid Fire", weaponType: "Longbow", facts: [], traitedFacts: [] };

  function build() {
    const skills = [HUNTERS_CALL, CALL_OF_THE_WILD, LONGBOW_2].map((s) => ({ ...s }));
    _applyTraitWeaponSkillBuffs([WINDBORNE_NOTES], skills);
    return skills;
  }

  test("the catalog adds a Regeneration traited fact to each warhorn skill only", () => {
    const [hc, cotw, lb] = build();
    for (const s of [hc, cotw]) {
      expect(s.traitedFacts).toEqual([expect.objectContaining({ status: "Regeneration", duration: 6, requires_trait: WN })]);
    }
    expect(lb.traitedFacts).toEqual([]);
  });

  test("running the supplement twice adds the fact once", () => {
    const skills = build();
    _applyTraitWeaponSkillBuffs([WINDBORNE_NOTES], skills);
    expect(skills[0].traitedFacts).toHaveLength(1);
  });

  test("the tooltip shows 6s Regeneration in PvE and the trait's 4s in WvW", () => {
    const [hc, cotw] = build();
    setBuild("pve", WN, [WINDBORNE_NOTES]);
    expect(traited(resolveEntityFacts({ ...hc, wvwFacts: undefined }))).toEqual(["Regeneration 6s"]);
    setBuild("wvw", WN, [WINDBORNE_NOTES]);
    expect(traited(resolveEntityFacts(hc))).toEqual(["Regeneration 4s"]);
    expect(traited(resolveEntityFacts(cotw))).toEqual(["Regeneration 4s"]);
  });
});
