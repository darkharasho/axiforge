"use strict";

const { analyzeBoons, isAllyTargeted, normalizeName } = require("../../src/engine/boons");

describe("normalizeName", () => {
  test("normalizes Blind to Blinded", () => {
    expect(normalizeName("Blind")).toBe("Blinded");
  });

  test("normalizes Cripple to Crippled", () => {
    expect(normalizeName("Cripple")).toBe("Crippled");
  });

  test("returns unknown names unchanged", () => {
    expect(normalizeName("Might")).toBe("Might");
  });
});

describe("isAllyTargeted", () => {
  test("returns true when boon name appears in ally sentence", () => {
    expect(isAllyTargeted("Grant Might to nearby allies.", "Might", [])).toBe(true);
  });

  test("returns false when boon is in description but not with ally word", () => {
    expect(isAllyTargeted("Gain Might. Attack enemies.", "Might", [])).toBe(false);
  });

  test("returns false with no description", () => {
    expect(isAllyTargeted(null, "Might", [])).toBe(false);
  });

  test("returns true for generic ally mention when boon not named", () => {
    expect(isAllyTargeted("Grant boons to allies.", "Fury", [])).toBe(true);
  });

  test("returns false for unnamed boon when specific boons named with allies", () => {
    expect(isAllyTargeted("Grant might to allies.", "Fury", ["Might"])).toBe(false);
  });
});

describe("analyzeBoons", () => {
  test("extracts boon from skill with Buff fact", () => {
    const skills = [{
      name: "For Great Justice!",
      description: "Grant Might and Fury to yourself and allies.",
      icon: "",
      facts: [
        { type: "Buff", status: "Might", apply_count: 3, duration: 8 },
        { type: "Buff", status: "Fury", apply_count: 1, duration: 8 },
      ],
    }];
    const result = analyzeBoons(skills, [], new Map());
    expect(result.boons.length).toBe(2);
    expect(result.boons.find((b) => b.name === "Might")).toBeDefined();
    expect(result.boons.find((b) => b.name === "Fury")).toBeDefined();
  });

  test("extracts boon from an equipped relic (issue #296)", () => {
    // Relic of the Astral Ward — facts come from gw2Data/relicFacts.json
    const relics = [{
      id: 100388,
      name: "Relic of the Astral Ward",
      description: "Gain a Signet of the Astral Ward after using a signet skill. Using a signet skill while this signet is active consumes it to remove conditions from nearby allies and grant them resistance.",
      icon: "",
      facts: [
        { type: "Buff", text: "Resistance", status: "Resistance", duration: 2, apply_count: 1 },
        { type: "Number", text: "Conditions Removed", value: 2 },
      ],
    }];
    const result = analyzeBoons([], [], new Map(), new Set(), relics);
    const resistance = result.boons.find((b) => b.name === "Resistance");
    expect(resistance).toBeDefined();
    expect(resistance.sources.length).toBe(1);
    expect(resistance.sources[0].type).toBe("relic");
    expect(resistance.sources[0].name).toBe("Relic of the Astral Ward");
    expect(resistance.sources[0].duration).toBe(2);
    expect(resistance.sources[0].isAlly).toBe(true);
  });

  test("omitting relics leaves boons unchanged", () => {
    const skills = [{
      name: "Test",
      description: "Grant Might.",
      icon: "",
      facts: [{ type: "Buff", status: "Might", apply_count: 1, duration: 5 }],
    }];
    expect(analyzeBoons(skills, [], new Map()).boons.length).toBe(1);
  });

  test("extracts condition from skill", () => {
    const skills = [{
      name: "Sword of Justice",
      description: "Create a Sword of Justice.",
      icon: "",
      facts: [{ type: "Buff", status: "Burning", apply_count: 2, duration: 3 }],
    }];
    const result = analyzeBoons(skills, [], new Map());
    expect(result.conditions.length).toBe(1);
    expect(result.conditions[0].name).toBe("Burning");
  });

  test("deduplicates by source + stacks + duration + context", () => {
    const skill = {
      name: "Skill A", description: "", icon: "",
      facts: [
        { type: "Buff", status: "Might", apply_count: 3, duration: 8 },
        { type: "Buff", status: "Might", apply_count: 3, duration: 8 },
      ],
    };
    const result = analyzeBoons([skill], [], new Map());
    const might = result.boons.find((b) => b.name === "Might");
    expect(might.sources).toHaveLength(1);
  });

  test("handles NoData section context for conditional facts", () => {
    const skill = {
      name: "Skill B", description: "", icon: "",
      facts: [
        { type: "NoData", text: "On Critical Hit" },
        { type: "Buff", status: "Fury", apply_count: 1, duration: 4 },
      ],
    };
    const result = analyzeBoons([skill], [], new Map());
    const fury = result.boons.find((b) => b.name === "Fury");
    expect(fury.sources[0].context).toBe("On Critical Hit");
  });

  test("applies Twisted Medicine ally override for Elixir skills", () => {
    const overrides = new Map([
      ["trait:2220", { allyTargeted: ["elixir"] }],
    ]);
    const skills = [{
      name: "Elixir B", description: "Drink Elixir B.", icon: "",
      categories: ["Elixir"],
      facts: [{ type: "Buff", status: "Fury", apply_count: 1, duration: 5 }],
    }];
    const traits = [{ id: 2220, name: "Twisted Medicine", facts: [] }];
    const result = analyzeBoons(skills, traits, overrides, new Set([2220]));
    const fury = result.boons.find((b) => b.name === "Fury");
    expect(fury.sources[0].isAlly).toBe(true);
  });

  test("includes traited_facts boons when required trait is active", () => {
    const skills = [{
      name: "Well of Gloom",
      description: "Well. Shadowstep to your target location and drop a well that cripples foes and heals allies.",
      icon: "",
      facts: [
        { type: "Buff", status: "Crippled", apply_count: 1, duration: 2 },
      ],
      traitedFacts: [
        { type: "Buff", status: "Resistance", apply_count: 1, duration: 3, requires_trait: 2285 },
      ],
    }];
    // Trait 2285 is active
    const result = analyzeBoons(skills, [], new Map(), new Set([2285]));
    const resistance = result.boons.find((b) => b.name === "Resistance");
    expect(resistance).toBeDefined();
    expect(resistance.sources).toHaveLength(1);
    expect(resistance.sources[0].name).toBe("Well of Gloom");
  });

  test("excludes traited_facts boons when required trait is NOT active", () => {
    const skills = [{
      name: "Well of Gloom",
      description: "Well. Shadowstep to your target location and drop a well that cripples foes and heals allies.",
      icon: "",
      facts: [
        { type: "Buff", status: "Crippled", apply_count: 1, duration: 2 },
      ],
      traitedFacts: [
        { type: "Buff", status: "Resistance", apply_count: 1, duration: 3, requires_trait: 2285 },
      ],
    }];
    // Trait 2285 is NOT active
    const result = analyzeBoons(skills, [], new Map(), new Set([1234]));
    const resistance = result.boons.find((b) => b.name === "Resistance");
    expect(resistance).toBeUndefined();
  });

  test("traited_facts with overrides index replaces base fact", () => {
    const skills = [{
      name: "Test Skill",
      description: "Grant Might to allies.",
      icon: "",
      facts: [
        { type: "Buff", status: "Might", apply_count: 3, duration: 8 },
      ],
      traitedFacts: [
        { type: "Buff", status: "Might", apply_count: 5, duration: 10, requires_trait: 100, overrides: 0 },
      ],
    }];
    const result = analyzeBoons(skills, [], new Map(), new Set([100]));
    const might = result.boons.find((b) => b.name === "Might");
    expect(might).toBeDefined();
    expect(might.sources).toHaveLength(1);
    expect(might.sources[0].stacks).toBe(5);
    expect(might.sources[0].duration).toBe(10);
  });

  test("sorts boons by display order, conditions alphabetically", () => {
    const skills = [{
      name: "Multi", description: "", icon: "",
      facts: [
        { type: "Buff", status: "Vigor", apply_count: 1, duration: 5 },
        { type: "Buff", status: "Aegis", apply_count: 1, duration: 3 },
        { type: "Buff", status: "Weakness", apply_count: 1, duration: 3 },
        { type: "Buff", status: "Burning", apply_count: 1, duration: 3 },
      ],
    }];
    const result = analyzeBoons(skills, [], new Map());
    // Aegis comes before Vigor in GW2 display order
    const boonNames = result.boons.map((b) => b.name);
    expect(boonNames.indexOf("Aegis")).toBeLessThan(boonNames.indexOf("Vigor"));
    // Conditions sorted alphabetically
    const condNames = result.conditions.map((c) => c.name);
    expect(condNames).toEqual([...condNames].sort());
  });
});

describe("analyzeBoons — game-mode fact splits", () => {
  // Feverish Pulse's shape: PvE alacrity, WvW/PvP quickness.
  const splitTrait = {
    id: 2369,
    name: "Feverish Pulse",
    description: "Using a chant reduces the recharge of your other chants and grants boons to affected allies.",
    facts: [{ type: "Buff", status: "Alacrity", apply_count: 1, duration: 6 }],
    wvwFacts: [{ type: "Buff", status: "Quickness", apply_count: 1, duration: 1 }],
    pvpFacts: [{ type: "Buff", status: "Quickness", apply_count: 1, duration: 2 }],
  };

  function boonNames(gameMode) {
    return analyzeBoons([], [splitTrait], new Map(), new Set([2369]), [], gameMode)
      .boons.map((b) => b.name);
  }

  test("uses wvwFacts in WvW", () => {
    expect(boonNames("wvw")).toEqual(["Quickness"]);
  });

  test("uses pvpFacts in PvP", () => {
    expect(boonNames("pvp")).toEqual(["Quickness"]);
  });

  test("uses the PvE facts otherwise", () => {
    expect(boonNames("pve")).toEqual(["Alacrity"]);
    expect(boonNames(undefined)).toEqual(["Alacrity"]);
  });

  test("an empty per-mode array means the entity grants nothing in that mode", () => {
    const pveOnly = { name: "PvE Only", description: "", facts: [{ type: "Buff", status: "Might", apply_count: 5, duration: 10 }], wvwFacts: [] };
    expect(analyzeBoons([pveOnly], [], new Map(), new Set(), [], "wvw").boons).toEqual([]);
    expect(analyzeBoons([pveOnly], [], new Map(), new Set(), [], "pve").boons).toHaveLength(1);
  });

  // Issue #348: Shadestep makes Grasping Shadows grant alacrity in PvE but
  // regeneration in WvW/PvP. The API's traited_facts on the skill carry both
  // with no mode tag; the trait's wiki split is what says which mode gets which.
  describe("traited facts follow the requiring trait's mode split", () => {
    const shadestep = {
      id: 2289,
      name: "Shadestep",
      description: "Shadow Shroud skills provide additional supportive effects to nearby allies and your tethered ally.",
      facts: [
        { type: "Buff", status: "Alacrity", apply_count: 1, duration: 5 },
        { type: "Buff", status: "Protection", apply_count: 1, duration: 5 },
      ],
      wvwFacts: [
        { type: "Buff", status: "Regeneration", apply_count: 1, duration: 3 },
        { type: "Buff", status: "Protection", apply_count: 1, duration: 5 },
      ],
      pvpFacts: [
        { type: "Buff", status: "Regeneration", apply_count: 1, duration: 3 },
        { type: "Buff", status: "Protection", apply_count: 1, duration: 5 },
      ],
    };
    const graspingShadows = {
      id: 63107,
      name: "Grasping Shadows",
      description: "Unleash darkness in a targeted area, inflicting conditions on foes and cleansing allies.",
      facts: [],
      traitedFacts: [
        { type: "Buff", status: "Alacrity", apply_count: 1, duration: 5, requires_trait: 2289 },
        { type: "Buff", status: "Regeneration", apply_count: 1, duration: 3, requires_trait: 2289 },
      ],
    };

    function sourcesFor(boon, gameMode) {
      const { boons } = analyzeBoons([graspingShadows], [shadestep], new Map(), new Set([2289]), [], gameMode);
      return (boons.find((b) => b.name === boon)?.sources || []).map((s) => s.name);
    }

    test("WvW: Grasping Shadows is not an alacrity source", () => {
      expect(sourcesFor("Alacrity", "wvw")).not.toContain("Grasping Shadows");
      expect(sourcesFor("Regeneration", "wvw")).toContain("Grasping Shadows");
    });

    test("PvP: Grasping Shadows is not an alacrity source", () => {
      expect(sourcesFor("Alacrity", "pvp")).not.toContain("Grasping Shadows");
    });

    test("PvE: Grasping Shadows grants alacrity, not regeneration", () => {
      expect(sourcesFor("Alacrity", "pve")).toContain("Grasping Shadows");
      expect(sourcesFor("Regeneration", "pve")).not.toContain("Grasping Shadows");
    });

    test("requiring trait without a split leaves traited facts alone", () => {
      const plainTrait = { id: 2289, name: "Shadestep", description: "", facts: shadestep.facts };
      for (const mode of ["pve", "wvw"]) {
        const { boons } = analyzeBoons([graspingShadows], [plainTrait], new Map(), new Set([2289]), [], mode);
        expect(boons.find((b) => b.name === "Alacrity").sources.map((s) => s.name)).toContain("Grasping Shadows");
      }
    });
  });

  test("entities with no split are unaffected by game mode", () => {
    const plain = { name: "Plain", description: "", facts: [{ type: "Buff", status: "Fury", apply_count: 1, duration: 3 }] };
    for (const mode of ["pve", "wvw", "pvp"]) {
      expect(analyzeBoons([plain], [], new Map(), new Set(), [], mode).boons.map((b) => b.name)).toEqual(["Fury"]);
    }
  });
});
