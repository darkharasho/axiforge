# Guild Comps Window: Game-Style Layout — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redraw the Guild Comps plugin window as two Hero-panel-style tabs, Build (skill bar above three trait lines) and Equipment (armor left, trinkets right, weapons and relic in the middle), with real GW2 icons and differences ringed on the icons.

**Architecture:** Data, matching, gear check and caching stay as they are. `gw2Lookup.js` learns icons, specializations and professions. A new pure module `layout.js` turns a build, its differences, the live character and the lookups into two tab models (plain objects, tested). `comps.js` draws those models; `comps.html` styles them with AxiDPS theme variables. `buildSections` and the section UI go.

**Tech Stack:** Plain HTML/JS AxiDPS plugin, UMD modules (`root.X` in the page, `module.exports` under node), `node --test`, AxiDPS SDK (`/_sdk/axidps.js`, `data-tip` tooltips), GW2 API v2.

**Spec:** `docs/superpowers/specs/2026-12-14-guild-comps-window-design.md` (this repo). Parent spec: `docs/superpowers/specs/2026-12-14-guild-comps-in-game-design.md`.

**Repo:** all code is in `~/Documents/GitHub/axidps-guild-comps` (branch `main`, head `56570b9`, not pushed). This plan file lives in the AxiForge worktree only because the specs do.

## Global Constraints

- Only what the window draws changes. `compsClient.js`, `match.js`, `gearCheck.js` logic, the cache budget (cache ≤ 14000 UTF-8 bytes, all settings ≤ 16000 bytes) and the Worker are untouched.
- Manifest `network` becomes exactly `["build.axi.link", "api.guildwars2.com", "render.guildwars2.com"]`. Permissions stay `["build", "gw2api"]`, `"gw2api": ["account"]`.
- The player's build and gear never leave the plugin. Icon and lookup requests carry only public GW2 ids; no key on `api.guildwars2.com` or `render.guildwars2.com`.
- One fixed body width for both tabs: `calc(350px * var(--text-scale, 1))`. Switching tabs never changes the width.
- Colours only from AxiDPS theme variables (`--text`, `--title`, `--dim`, `--faint`, `--line`, `--raise`, `--btn`, `--accent`, `--accent-line`, `--accent-soft`, `--good`, `--bad`, `--rs`, `--bw`). No game frames, borders or fonts.
- UI text: sentence case, plain words, product "AxiDPS". Tab labels exactly `Build` and `Equipment`. Header summary unchanged ("Matches" / "<n> differences"). No real names (examples use Morph).
- A missing icon (lookup failed, offline, image error) draws a plain tile with the name as text, never a broken image.
- Hover is never the only way to learn a difference: each tab lists its differences as text under the panel (the existing `gearCheck.describe` lines).
- Tests: `npm test` (node --test). Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Icons unavailable** (offline, GW2 API down, image 404): every tile still shows a name and the layout keeps its shape. Tests in Task 2 (models with null icons) and Task 3 (image error swaps to text tile, preview scene `#offline`).
2. **No character** (loading screen, character select, `live` null or gone): Build tab shows the build lit with no rings; Equipment shows empty tiles for armor, trinkets and weapons with the build's stat labels, the build's own rune/sigil/infusion icons, and the relic by name. Test in Task 2.
3. **Weapon skills the API can't pin down** (Elementalist attunements, Thief dual skills, Revenant, unknown weapon, profession lookup failed): those slots draw empty tiles, never a wrong skill. Test in Task 2.
4. **Whole trait line wrong** (player runs a different specialization in that slot): the line's emblem is ringed, picks drawn as the build wants, and its three differences count on the Build tab. Test in Task 2.
5. **Large text scale and long names** (`--text-scale` 1.5, "Celestial", "Harrier's", two-handed weapon with no off hand): nothing overflows the fixed width; long labels truncate with an ellipsis and keep the full text in `data-tip`; a two-handed weapon's off-hand tile is hidden. Checked in Task 3 preview at text scale 1 and 1.5.

---

### Task 1: Lookup learns icons, specializations and professions

**Files:**
- Modify: `gw2Lookup.js`
- Test: `gw2Lookup.test.js`

**Interfaces:**
- Consumes: existing `createLookup({fetchImpl, cache})`.
- Produces (all return Promises, `null` on failure, same batching):
  - `item(id)` → `{name, type, details, icon}` (adds `icon`)
  - `skill(id)` → `{name, icon}`; `skillName(id)` keeps returning the name string
  - `trait(id)` → `{name, icon}`; `traitName(id)` keeps returning the name string
  - `specialization(id)` → `{name, icon, background, elite, minorTraits: [id×3], majorTraits: [id×9]}` (from `/v2/specializations`, `minor_traits` / `major_traits` in the API's order)
  - `profession(name)` → `{weapons: {<ApiType>: [{id, slot, offhand?, attunement?}]}}` from `/v2/professions?ids=<Name>`; **memory only, never written to `cache`** (it's large)
  - `gw2Lookup.iconUrl(stored)` → full `https://render.guildwars2.com/file/…` URL, or `""` for null/empty
- Icons are stored in the cache as the part after `https://render.guildwars2.com/file/` (e.g. `"6B1B…/103362.png"`), to save settings bytes; `iconUrl` restores it. An icon on any other host is stored as `null`.

- [ ] **Step 1: Write the failing tests** in `gw2Lookup.test.js`:
  - `item icon stored short and restored by iconUrl`: API row `{id: 24836, name: "Superior Rune of the Scholar", icon: "https://render.guildwars2.com/file/ABC/123.png", type: "UpgradeComponent", details: {}}` → `cache.items[24836].icon === "ABC/123.png"` and `gw2Lookup.iconUrl("ABC/123.png") === "https://render.guildwars2.com/file/ABC/123.png"`.
  - `icon on another host is dropped`: `icon: "https://evil.example/x.png"` → `.icon === null`.
  - `skill and trait return name and icon; skillName/traitName still names`.
  - `specialization keeps minor and major trait ids in order`: row with `minor_traits: [1,2,3]`, `major_traits: [10..18]` → `{minorTraits: [1,2,3], majorTraits: [10,…,18]}`.
  - `profession is not persisted`: after `profession("Guardian")` resolves, `cache.professions === undefined`, and a second call makes no second fetch.
  - `old cached names without icons still resolve` (a cache from 0.1.0 with `skills: {5: "Name"}` → `skillName(5) === "Name"`, `skill(5)` refetches to get the icon).

- [ ] **Step 2: Run** `npm test` → the new tests fail.

- [ ] **Step 3: Implement** in `gw2Lookup.js`: new `KINDS` entries for `specializations` and `professions` (`/v2/professions` takes names as ids: let `validId` accept a non-empty `[A-Za-z]+` for that kind only), `icon` in `items` / `skills` / `traits` rows, a `persist: false` flag honoured for professions, and the upgrade path for old string-valued `skills` / `traits` cache entries (string → name only; `skill()` treats it as a miss).

- [ ] **Step 4: Run** `npm test` → all pass.

- [ ] **Step 5: Commit** `feat: lookup icons, specializations and professions`.

---

### Task 2: Tab models (`layout.js`)

**Files:**
- Create: `layout.js`
- Test: `layout.test.js`
- Modify: `view.js` (remove `buildSections` and its tests in `view.test.js`; keep `namesNeeded` only if `comps.js` still needs it after Task 3, else remove)

**Interfaces:**
- Consumes: diff objects from `gearCheck.diffBuild` (`{area, slot, have, want}`; areas `trait`, `skill`, `weapon`, `stats`, `rune`, `sigil`, `infusion`, `relic`; gear `slot` uses API names `Helm`…`Ring2`, `WeaponA1`…; trait `slot` is `"<line name> adept|master|grandmaster"`; skill `slot` is `Heal` / `Utility` / `Elite`), `gearCheck.describe(d)`, the Task 1 lookup.
- Produces (pure; `info` is the resolved lookups, so the models are synchronous and testable):
  - `layout.needed(axBuild, live)` → `{specializations: [id], traits: [id], skills: [id], items: [id], professions: [name]}`: every id either tab draws (all 3 minor + 9 major traits come from `specializations`, so `traits` is filled after specializations resolve: `layout.traitsOf(info.specializations)` → `[id]`).
  - `layout.buildTab(axBuild, diffs, live, info)` → `{skillBar: [Tile×10], lines: [Line×3], notes: [string], count}`
    - `Tile = {key, label, name, icon, off, tip, empty}`; `icon` is a full URL or `""`.
    - `Line = {name, icon, background, off, minors: [Tile×3], columns: [[Trait×3]×3]}`, `Trait = Tile & {chosen}`.
    - `skillBar` order: weapon 1–5 (from the build's set A weapons via `info.professions`), heal, utility ×3, elite. Under water (`live.underwater`) it uses `underwaterSkills` and the aquatic weapon.
  - `layout.equipmentTab(axBuild, diffs, live, info)` → `{armor: [Gear×6], trinkets: [Gear×6], weapons: {A: [Gear, Gear|null], B: [Gear, Gear|null]}, relic: Gear, extras: [Tile] (food, utility, not checked), notes: [string], count}`
    - `Gear = Tile & {stat, upgrades: [Tile]}`; `stat` is the build's wanted stat label ("Berserker"), `upgrades` the rune or sigils then infusions, each with its own `off`.
    - Armor order Helm, Shoulders, Coat, Gloves, Leggings, Boots; trinkets Backpack, Accessory1, Accessory2, Amulet, Ring1, Ring2.
    - A gear tile's `icon` is the **player's** equipped item icon (feed `equipment[].id` → `info.items`), or `""` with no character / empty slot. Runes, sigils and infusions use the build's ids → their own icons. The relic uses the player's relic icon, else `""` with the build's relic name (AxiForge stores the relic by name, so there is no build icon).
    - A two-handed main hand (no off hand in the build) gives `null` for the off-hand entry.
- Rules:
  - Every diff lands on exactly one tile (or a line emblem) and in exactly one tab's `notes`. Build tab: areas `trait`, `skill`. Equipment tab: the rest. `count` = that tab's diff count; the two counts sum to `diffs.length`.
  - A `Utility` skill diff rings the build's utility tile whose name equals `d.want`.
  - Whole line wrong: when the live character has no line with the build line's id, the `Line.off` is true and its tiles are not individually ringed; its trait diffs still count and list.
  - `live` null (or gone; callers pass `compareWith(feed)`): no tile is `off`, `notes` is `[]`, `count` is 0.
  - Weapon skills: from `info.professions[profession].weapons[<ApiType>]` take main-hand slots `Weapon_1`–`Weapon_3` (`Weapon_1`–`Weapon_5` for a two-handed weapon) and off-hand `Weapon_4`–`Weapon_5`, skipping entries that have `offhand` or `attunement` set. A slot with no entry, or several candidates, is an `empty` tile. Revenant: all five weapon tiles still come from the weapon, heal/utility/elite drawn as the build lists them (they're not checked, so never `off`).
  - AxiForge weapon → API type: title case, with `harpoon` → `Speargun`, `shortbow` → `Shortbow`, `longbow` → `Longbow`, `spear` → `Spear` (verify every key against a real `/v2/professions?ids=all` answer saved as a trimmed fixture `test/fixtures/professions.json`).
  - `tip` for a gear tile: `"<label>: <stat> <item name>"` plus `"\nBuild wants <want>"` per diff on it; for a skill or trait: its name, plus the same "Build wants" line.

- [ ] **Step 1: Write the failing tests** in `layout.test.js` using fixtures built from the existing `view.test.js` / `gearCheck.test.js` Firebrand data plus `test/fixtures/professions.json`:
  - `build tab: skill bar is weapon 1-5, heal, 3 utilities, elite, in order` (10 tiles, keys `w1`…`w5`, `heal`, `u1`…`u3`, `elite`).
  - `build tab: three lines with 3 minors and 3x3 majors, chosen ones marked`.
  - `build tab: a utility diff rings the utility whose name matches`.
  - `build tab: whole line wrong rings the emblem and counts its three diffs`.
  - `equipment tab: armor and trinket order, stat labels, player icons`.
  - `equipment tab: two-handed weapon has no off-hand tile`.
  - `counts split by tab and sum to all diffs; each diff in exactly one notes list`.
  - `no character: nothing off, no notes, counts 0; equipment tiles empty but rune and sigil icons present; relic by name`.
  - `missing icons give "" and keep names` (all `info` icon fields null).
  - `elementalist attunement and thief dual skills give empty weapon tiles; unknown weapon type gives empty tiles`.
  - `underwater uses underwaterSkills and the aquatic weapon`.

- [ ] **Step 2: Run** `npm test` → fail (no `layout.js`).

- [ ] **Step 3: Implement** `layout.js` (UMD like `view.js`, `req("gearCheck", "./gearCheck.js")` for `describe`). Remove `buildSections` from `view.js` and its tests.

- [ ] **Step 4: Run** `npm test` → all pass.

- [ ] **Step 5: Commit** `feat: Build and Equipment tab models`.

---

### Task 3: Draw the tabs

**Files:**
- Modify: `comps.html` (styles, load `layout.js`), `comps.js`, `axidps-plugin.json` (network), `dev/preview.js` (scenes, real ids so icons load, text-scale toggle), `README.md` (why `render.guildwars2.com` is needed), `media/thumb.png` (regenerated from `#thumb`)

**Interfaces:**
- Consumes: Task 1 lookup, Task 2 `layout.needed / traitsOf / buildTab / equipmentTab`, existing `cv.compareWith`, `gearCheck.diffBuild`, `save()` and the settings object.
- Produces: settings key `tab` (`"build"` | `"equipment"`, default `"build"`), remembered per window; included in `fitSettings`'s `base` so the budget counts it.

- [ ] **Step 1: Replace `drawBuild`'s section drawing.** After the build title row: a tab row (`Build` / `Equipment`, each with a small `--bad` count when its `count > 0`, same button styling as today's build tabs). Resolve lookups in two waves (specializations and professions first, then traits, skills, items via `layout.needed` / `traitsOf`), keep the `gen` guard and `save()` after the lookup learns, then draw the chosen tab and its `notes` as the existing `ul.diffs` list (with the "Show all n" behaviour) under the panel. Build notes and food/utility keep their current treatment: notes collapsible under both tabs, food/utility as `extras` on the Equipment tab marked "(not checked)" in their tip.

- [ ] **Step 2: Tiles.** One `tile(t, size)` helper: an `img` with `src=t.icon`, `alt=""`, `data-tip=t.tip`; on `error` or empty icon it becomes a text tile showing a short form of `t.name` (first letters) with the full name in `data-tip`. `off` adds a 2px `--bad` ring; chosen traits get an `--accent-line` ring and full opacity; unchosen majors 40% opacity. Lines draw the spec `background` faintly (low opacity, `--raise` underneath) behind emblem + minors + columns, left to right like the game. Equipment: CSS grid `auto 1fr auto`; stat labels on the outer side of the armor and trinket columns, `text-overflow: ellipsis`; weapons A over B and the relic in the middle column; upgrades as small icons under or beside their slot.

- [ ] **Step 3: Manifest and README.** Add `render.guildwars2.com` to `network` (Global Constraints list exactly). README: one line saying it's GW2's icon server, used only to show icons, and that no key or character data is sent.

- [ ] **Step 4: Preview.** Update `dev/preview.js` fixtures to real GW2 ids (a real Firebrand build) so icons load in the browser, and add a `?scale=1.5` (or hash suffix) text-scale toggle. Check every scene (`#match`, `#mismatch`, `#nomatch`, `#nochar`, `#loading`, `#offline`, `#badkey-cache`, `#nothing`, `#thumb`) on both tabs at text scale 1 and 1.5; screenshot `#mismatch` both tabs into the report. Block `render.guildwars2.com` in one run (or point icons at a bad path) to confirm text tiles. Regenerate `media/thumb.png` (1280x720) from `#thumb`.

- [ ] **Step 5: Run** `npm test` → all pass; no console errors in the preview.

- [ ] **Step 6: Commit** `feat: game-style Build and Equipment tabs`.

Pending after this task (not doable here): in-game check with the developer pass, at text scale 1 and 1.5, that icons load in the overlay and tooltips show.

---

### Task 4: Two offline fixes parked from the last review

**Files:**
- Modify: `compsClient.js` (`trimForCache` → `skeleton`), `comps.js` (token-error text)
- Test: `compsClient.test.js`, `view.test.js`

**Interfaces:** unchanged.

- [ ] **Step 1: Write the failing tests:**
  - `a second trim keeps builds dropped by the first in dropped` (`compsClient.test.js`): trim a comp so build `e` is dropped, trim the result again smaller → `dropped` contains `e` as well as the newly dropped ids, and `e` is in neither `builds` nor missing from `dropped`.
  - `a GW2 API failure while getting the token names the GW2 API, not AxiForge`: the token-error decision (move it into `view.js` or `compsClient.readToken` if it isn't testable where it is) returns offline with a reason, and the line shown is "Can't reach the GW2 API right now." while a failed `/guild-comps` fetch keeps "Can't reach AxiForge right now".
- [ ] **Step 2: Run** `npm test` → fail.
- [ ] **Step 3: Implement:** in `skeleton`, `dropped` = union of `c.dropped || []` and the keys of `c.builds`; the offline line picks its wording from the reason.
- [ ] **Step 4: Run** `npm test` → pass.
- [ ] **Step 5: Commit** `fix: keep the not-saved list across trims; name the GW2 API when it's down`.
