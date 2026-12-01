"use strict";

const { ccTypeOfFact, ccTypesOfEntity, analyzeCrowdControl } = require("../../../src/renderer/modules/crowd-control");
const { computeCompPartyCoverage, buildPartyCoverageHTML } = require("../../../src/renderer/modules/comps/comp-boon-coverage");

describe("ccTypeOfFact", () => {
  test.each([
    [{ type: "Time", text: "Stun", duration: 2 }, "Stun"],
    [{ type: "Time", text: "Daze", duration: 1 }, "Daze"],
    [{ type: "Time", text: "Close-Range Stun", duration: 1 }, "Stun"],
    [{ type: "Time", text: "Initial Daze", duration: 1 }, "Daze"],
    [{ type: "Time", text: "Knockdown", duration: 2 }, "Knockdown"],
    [{ type: "Distance", text: "Knockback", distance: 300 }, "Knockback"],
    [{ type: "Distance", text: "Maximum Pushback", distance: 300 }, "Knockback"],
    [{ type: "Distance", text: "Launch", distance: 450 }, "Launch"],
    [{ type: "Number", text: "Pull", value: 600 }, "Pull"],
    [{ type: "Time", text: "Float", duration: 2 }, "Float"],
    [{ type: "Time", text: "Sink", duration: 2 }, "Sink"],
    [{ type: "Buff", status: "Fear", duration: 1 }, "Fear"],
    [{ type: "Buff", status: "Taunt", duration: 2 }, "Taunt"],
    [{ type: "PrefixedBuff", status: "Daze", duration: 1 }, "Daze"],
  ])("%j → %s", (fact, expected) => {
    expect(ccTypeOfFact(fact)).toBe(expected);
  });

  test.each([
    { type: "StunBreak", text: "StunBreak" },
    { type: "NoData", text: "Breaks Stun" },
    { type: "Time", text: "Self-Stun", duration: 1 },
    { type: "Time", text: "Missile Launch Interval", duration: 1 },
    { type: "Number", text: "Blades Launched", value: 3 },
    { type: "Number", text: "Defiance Break", value: 200 },
    { type: "Buff", status: "Time Sink", duration: 5 },
    { type: "Buff", status: "Defiant Stance", duration: 3 },
    { type: "Buff", status: "Crippled", duration: 3 },
    { type: "Percent", text: "Break Stun Recharge Increase", percent: 20 },
    { type: "Damage", text: "Pull Damage", hit_count: 1 },
  ])("not CC: %j", (fact) => {
    expect(ccTypeOfFact(fact)).toBeNull();
  });
});

describe("ccTypesOfEntity", () => {
  test("uses the mode's facts", () => {
    const skill = {
      name: "Shield Bash",
      facts: [{ type: "Time", text: "Stun", duration: 2 }],
      wvwFacts: [{ type: "Time", text: "Daze", duration: 1 }],
    };
    expect(ccTypesOfEntity(skill, "pve")).toEqual(["Stun"]);
    expect(ccTypesOfEntity(skill, "wvw")).toEqual(["Daze"]);
  });

  test("lists each CC type once, in display order", () => {
    const skill = {
      name: "Combo",
      facts: [
        { type: "Distance", text: "Launch", distance: 300 },
        { type: "Time", text: "Stun", duration: 1 },
        { type: "Time", text: "Level 2 stun", duration: 2 },
      ],
    };
    expect(ccTypesOfEntity(skill)).toEqual(["Stun", "Launch"]);
  });
});

describe("analyzeCrowdControl", () => {
  test("returns one entry per CC type per source, deduplicated", () => {
    const hammer = { id: 1, name: "Hammer Shock", icon: "h.png", facts: [{ type: "Time", text: "Daze", duration: 1 }] };
    const pull = { id: 2, name: "Pull", facts: [{ type: "Number", text: "Pull", value: 600 }, { type: "Time", text: "Stun", duration: 1 }] };
    const trait = { id: 3, name: "Brawler's Recovery", facts: [{ type: "Buff", status: "Fear", duration: 1 }] };
    const res = analyzeCrowdControl([hammer, pull, hammer], [trait]);
    expect(res.map((r) => `${r.ccType}:${r.sourceName}:${r.sourceType}`)).toEqual([
      "Daze:Hammer Shock:skill",
      "Stun:Pull:skill",
      "Pull:Pull:skill",
      "Fear:Brawler's Recovery:trait",
    ]);
    expect(res[0].skillIcon).toBe("h.png");
  });
});

describe("party coverage crowd control", () => {
  function makeCatalog(skillById) {
    return {
      skillById, traitById: new Map(), weaponSkillById: new Map(), specializationById: new Map(),
      skills: [], professionWeapons: {}, legendById: new Map(), petById: new Map(),
    };
  }
  function makeBuild(id, utilityIds) {
    return {
      id, title: id, profession: "Guardian", gameMode: "pve", specializations: [],
      skills: { healId: 0, utilityIds, eliteId: 0 }, equipment: { weapons: {} },
      underwaterMode: false, activeWeaponSet: 1,
    };
  }

  test("aggregates CC per party line and renders a Crowd Control section", async () => {
    const skills = new Map([
      [10, { id: 10, name: "Bane Signet", type: "Utility", icon: "b.png", facts: [{ type: "Time", text: "Knockdown", duration: 2 }] }],
      [11, { id: 11, name: "Sanctuary", type: "Elite", facts: [{ type: "Distance", text: "Knockback", distance: 200 }] }],
    ]);
    const catalog = makeCatalog(skills);
    const cache = new Map([["Guardian_pve", catalog]]);
    const comp = { id: "c", partyLines: [{ id: "l1", slots: ["b1", "b2"] }] };
    const b1 = makeBuild("b1", [10, 0, 0]);
    const b2 = makeBuild("b2", [10, 11, 0]);

    const data = await computeCompPartyCoverage(comp, [b1, b2], cache, async () => catalog);
    const cc = data.lines[0].crowdControl;
    expect(cc.get("Knockdown").count).toBe(2);
    expect(cc.get("Knockdown").sources.map((s) => s.sourceName)).toEqual(["Bane Signet", "Bane Signet"]);
    expect(cc.get("Knockback").count).toBe(1);
    expect(cc.has("Stun")).toBe(false);

    const html = buildPartyCoverageHTML(data);
    expect(html).toContain('data-section="cc"');
    expect(html).toContain("CROWD CONTROL");
    expect(html).toContain('data-cc-type="Knockdown"');
    expect(html).not.toContain('data-cc-type="Stun"');
  });
});
