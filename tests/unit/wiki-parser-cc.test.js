"use strict";

// Issue #361: wiki facts replace a skill's API facts, and the wiki parser used
// to skip every crowd-control fact template (stun, daze, knockdown, knockback,
// launch, pull, float, sink). Any wiki-resolved skill then carried no CC, so
// party coverage lost Well of Silence, Earthquake, Wrathful Grasp, ... while
// traits and condition-style CC (fear, taunt) still showed.

const { mapWikiFactToApiFact, parseWikitextFacts, parseAllTaggedFacts } = require("../../packages/gw2-data/src/wiki/parser");
const { ccTypesOfEntity } = require("../../src/renderer/modules/crowd-control");

const ccOf = (wikitext, gameMode = "pve") => ccTypesOfEntity({ facts: parseWikitextFacts(wikitext).facts }, gameMode);

describe("wiki parser keeps crowd-control facts (#361)", () => {
  test.each([
    ["stun", ["1"], { type: "Time", text: "Stun", duration: 1 }],
    ["daze", ["2"], { type: "Time", text: "Daze", duration: 2 }],
    ["knockdown", ["2"], { type: "Time", text: "Knockdown", duration: 2 }],
    ["float", ["1"], { type: "Time", text: "Float", duration: 1 }],
    ["sink", ["1"], { type: "Time", text: "Sink", duration: 1 }],
    ["knockback", ["300"], { type: "Distance", text: "Knockback", distance: 300 }],
    ["launch", ["200"], { type: "Distance", text: "Launch", distance: 200 }],
    ["pull", ["600"], { type: "Distance", text: "Pull", distance: 600 }],
  ])("%s becomes an API-shaped fact", (type, positional, expected) => {
    expect(mapWikiFactToApiFact(type, positional, {}, false, true)).toMatchObject(expected);
  });

  test("'<cc> alt' variants map like the base type (Head Shot's 'daze alt')", () => {
    expect(mapWikiFactToApiFact("daze alt", ["0.25"], {}, true, false)).toMatchObject({ type: "Time", text: "Daze", duration: 0.25 });
  });

  test("a CC fact without a value is still kept", () => {
    expect(mapWikiFactToApiFact("launch", [], {}, false, true)).toMatchObject({ type: "Distance", text: "Launch" });
  });

  test.each([
    ["Well of Silence", "{{skill fact|daze|2}}{{skill fact|radius|240}}", ["Daze"]],
    ["Earthquake", "{{skill fact|knockdown|2}}{{skill fact|combo|blast}}", ["Knockdown"]],
    ["Updraft", "{{skill fact|launch|alt=Launch|200}}", ["Launch"]],
    ["Wrathful Grasp", "{{skill fact|burning|5|stacks=3}}{{skill fact|pull|600}}", ["Pull"]],
    ["Gravity Well", "{{skill fact|knockdown|2}}{{skill fact|pull|240}}{{skill fact|float|1}}", ["Knockdown", "Pull", "Float"]],
    ["Shadowfall", "{{skill fact|pull|alt=Base Pull|1}}{{skill fact|pull|alt=Pull Distance Increase per Hit|50}}", ["Pull"]],
    // The wiki labels Temporal Rift's pull by its width; it still pulls.
    ["Temporal Rift", "{{skill fact|pull|alt=Width|300|icon=Radius.png}}", ["Pull"]],
  ])("%s keeps its CC through the wiki pipeline", (_name, wikitext, expected) => {
    expect(ccOf(wikitext)).toEqual(expected);
  });

  test("game-mode tagged CC lands in the right mode (Head Shot)", () => {
    const wikitext = "{{skill fact|daze alt|2|game mode = pve}}{{skill fact|daze alt|0.25|game mode = wvw pvp}}";
    const wvw = parseWikitextFacts(wikitext, true).facts;
    expect(ccTypesOfEntity({ facts: [], wvwFacts: wvw }, "wvw")).toEqual(["Daze"]);
    const tagged = parseAllTaggedFacts(wikitext).facts;
    expect(tagged.filter((f) => f.text === "Daze").map((f) => f._modes)).toEqual([["pve"], ["wvw", "pvp"]]);
  });

  test("Tides of Time: a CC named by an effect's label counts (Temporal Stasis = Stun)", () => {
    expect(ccOf("{{skill fact|effect|Temporal Stasis|1|alt=Stun|desc=Unable to act.}}")).toEqual(["Stun"]);
  });

  test("an effect whose label is not a CC is still not CC", () => {
    expect(ccOf("{{skill fact|effect|Signet of Fury (effect)|alt=Active Bonus|4}}")).toEqual([]);
  });
});
