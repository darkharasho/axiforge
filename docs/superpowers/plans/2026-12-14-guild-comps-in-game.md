# Guild comps in game Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Guild players see their guild's active AxiForge comps in an AxiDPS window, opened on the build for their current spec, with a live check of their own character against it.

**Architecture:** The Team Sync Worker gains guild links and active comps (D1), plus one public endpoint that takes a GW2 subtoken, asks the GW2 API for the account's guilds and returns those guilds' active comps with their builds. AxiForge desktop gets a GW2 API key, a Guilds section in the team window, and an Active toggle on team comps that first copies outside builds into the team. A new AxiDPS plugin fetches the comps, picks the build by elite spec and diffs it against the `build` feed locally.

**Tech Stack:** Cloudflare Worker + D1 + KV (CommonJS, jest with `tests/helpers/d1Shim.js`), Electron main/preload/renderer (jest), AxiDPS plugin (plain HTML/JS, `node --test`).

**Spec:** `docs/superpowers/specs/2026-12-14-guild-comps-in-game-design.md`

## Global Constraints

- Run jest with `--maxWorkers=2` (machine rule). Worker tests: `npm test -- tests/unit/worker-sync-<name> --maxWorkers=2`.
- The player's build and gear never leave the plugin. The plugin's only network calls: `GET https://build.axi.link/api/sync/guild-comps` (token only) and `api.guildwars2.com` lookups.
- A GW2 token or key is never stored on the server, never logged, never put in a URL query to our server (header `X-GW2-Token` only).
- Guild ids are stored and compared upper-cased.
- Active state and guild links are NOT items: do not touch `items`, `/changes` or team `seq`.
- `/guild-comps` reads builds only from the comp's own team (`items.team_id` = the comp's team, `type='build'`, `deleted=0`).
- UI text: sentence case, plain words; the product is "AxiDPS". No real names anywhere (examples use Morph).
- Plugin: id `darkharasho.guild-comps`, repo `darkharasho/axidps-guild-comps`, `"permissions": ["build", "gw2api"]`, `"gw2api": ["account"]`, `"network": ["build.axi.link", "api.guildwars2.com"]`.
- Plugin storage is `axidps.settings` only, max 16 KB per window: the cache must stay under 14 KB.

## Review Focus

1. **Expired or rejected token** (GW2 API 401/403 on `/v2/account`): Worker answers 401 `invalid_token`; plugin keeps showing the cached comps marked "as of <time>" and says to check the API key. Tests in Task 4 and Task 8.
2. **Build feed is `null`** (loading screen, character select): plugin keeps the last chosen build on screen and hides the difference marks instead of flagging everything. Test in Task 9.
3. **Comp whose build left the team after it was activated**: `/guild-comps` omits that build from `builds`; plugin shows the slot as "Build not shared with the guild". Tests in Task 4 and Task 10.
4. **One team linked to two of your guilds**: the team and its comps appear once, with both guild ids. Test in Task 4.
5. **Name forms differ** between AxiForge and the GW2 API ("Berserker's" vs "Berserker", "Superior Rune of the Scholar" vs "Rune of the Scholar"): a correct character shows no differences. Test in Task 10.

---

## Part 1 — Worker (`axiforge` repo, branch `feat/guild-comps`)

### Task 1: Migration and GW2 API helper

**Files:**
- Create: `workers/sync/migrations/0009_guild_comps.sql` (tables exactly as in the spec: `team_guilds`, `active_comps`, index `team_guilds_guild`)
- Create: `workers/sync/src/gw2.js`
- Test: `tests/unit/worker-sync-gw2.test.js`

**Interfaces:**
- Produces:
  - `normalizeGuildId(raw: string) -> string | null` — trims, upper-cases, returns null unless it matches `/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/`.
  - `async fetchAccountGuilds(token: string, deps) -> string[]` — `GET https://api.guildwars2.com/v2/account` with header `Authorization: Bearer <token>` via `deps.fetchImpl || fetch`; returns normalized `guilds`. Throws `Gw2Error` with `code: "invalid_token"` on 401/403, `code: "unavailable"` on any other non-2xx or network error.
  - `async fetchGuildInfo(guildId: string, deps) -> {name: string, tag: string | null}` — `GET /v2/guild/<id>` (no key). Throws `Gw2Error("unavailable")` on failure.
  - `class Gw2Error extends Error { code }`

- [ ] **Step 1: Write failing tests** — with a fake `fetchImpl`:
  - `fetchAccountGuilds` returns `["4BBB52AA-D768-4FC6-8EDE-C299F2822F0F"]` for a body `{guilds: ["4bbb52aa-d768-4fc6-8ede-c299f2822f0f"]}` and sent `Authorization: Bearer tok`.
  - 401 → rejects with `code === "invalid_token"`; 500 and a thrown fetch → `code === "unavailable"`.
  - `normalizeGuildId("nope")` is `null`.
  - The migration applies twice without error (`createTestD1().applyMigrations()` twice).
- [ ] **Step 2: Run** `npm test -- tests/unit/worker-sync-gw2 --maxWorkers=2` — expect FAIL (module missing).
- [ ] **Step 3: Implement** the migration and `gw2.js`.
- [ ] **Step 4: Run** the same command — expect PASS; also `npm test -- tests/unit/worker-sync-d1shim --maxWorkers=2` still PASS.
- [ ] **Step 5: Commit** `feat(sync): guild link + active comp tables, GW2 API helper`

### Task 2: Guild link endpoints

**Files:**
- Create: `workers/sync/src/guilds.js`
- Modify: `workers/sync/src/router.js` (ROUTES)
- Test: `tests/unit/worker-sync-guilds.test.js` (copy `setup()` from `worker-sync-teams.test.js`)

**Interfaces:**
- Consumes: `fetchAccountGuilds`, `fetchGuildInfo`, `normalizeGuildId`, `Gw2Error` (Task 1); `requireMembership(env, teamId, userId)` from `teams.js`.
- Produces handlers `(request, env, deps, auth, params)`:
  - `listGuilds` — `GET /teams/:teamId/guilds` → `200 [{guildId, name, tag, linkedBy: {id, login}, linkedAt}]`
  - `linkGuild` — `POST /teams/:teamId/guilds` body `{guildId, gw2Token}` → `201 {guildId, name, tag, linkedBy, linkedAt}`; re-linking an existing pair is `200` with the existing row.
  - `unlinkGuild` — `DELETE /teams/:teamId/guilds/:guildId` → `204`.

- [ ] **Step 1: Write failing tests:**
  - non-member → 404 on all three (same as other team routes).
  - link with a token whose account lists the guild → 201, row listed with `name: "Dragon's Hoard"`, `tag: "DH"`, `linkedBy.login: "member"` (a plain member can link).
  - token whose account lacks the guild → 403 `forbidden`, message "Your GW2 account isn't in that guild."; nothing stored.
  - GW2 401 → 400 `invalid` "That GW2 API key was refused."; GW2 down → 502 `unavailable`.
  - bad guild id → 400. The token never appears in any D1 row (scan all `team_guilds` columns).
  - unlink by any member → 204, list empty; unlink of a missing link → 404.
  - rate limit: 10 link attempts per user per minute via `checkRateLimit` → the 11th is 429.
- [ ] **Step 2: Run** `npm test -- tests/unit/worker-sync-guilds --maxWorkers=2` — FAIL.
- [ ] **Step 3: Implement** `guilds.js` and add the three ROUTES (auth required).
- [ ] **Step 4: Run** it and `tests/unit/worker-sync-router` — PASS.
- [ ] **Step 5: Commit** `feat(sync): link teams to GW2 guilds`

### Task 3: Active comp endpoints

**Files:**
- Create: `workers/sync/src/activeComps.js`
- Modify: `workers/sync/src/router.js`
- Test: `tests/unit/worker-sync-active.test.js`

**Interfaces:**
- Consumes: `requireMembership`.
- Produces:
  - `listActive` — `GET /teams/:teamId/active` → `200 {compIds: string[]}` (only ids of live comps; stale rows for deleted comps are skipped).
  - `setActive` — `PUT /teams/:teamId/active/:compId` → `204`; `404` if no live comp item with that id in the team; `409` `{error: {code: "conflict", message: "Some builds aren't in this team.", buildIds: [...]}}` when any id in the comp body's `buildIds` is not a live `build` item of the same team.
  - `clearActive` — `DELETE /teams/:teamId/active/:compId` → `204` (idempotent).
  - `outsideBuildIds(env, teamId, comp) -> Promise<string[]>` (exported for Task 4).

- [ ] **Step 1: Write failing tests:** member can set/clear; two comps active at once both listed; comp with one personal build id → 409 listing exactly that id; comp with a build id living in another team → 409; deleted comp → 404 on set and missing from list; non-member → 404.
- [ ] **Step 2: Run** `npm test -- tests/unit/worker-sync-active --maxWorkers=2` — FAIL.
- [ ] **Step 3: Implement.** Parse `items.body` with `JSON.parse` inside try; unparsable body → treat as no builds.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(sync): mark team comps active`

### Task 4: Public `/guild-comps` endpoint

**Files:**
- Create: `workers/sync/src/guildComps.js`
- Modify: `workers/sync/src/router.js` (route with `requiresAuth=false`; answer `OPTIONS /guild-comps` before the route loop)
- Test: `tests/unit/worker-sync-guild-comps.test.js`

**Interfaces:**
- Consumes: `fetchAccountGuilds` (Task 1), `sha256Hex` (`db.js`), `checkRateLimit`.
- Produces: `getGuildComps(request, env, deps)` → `200` body exactly:
  ```
  {guilds: [{guildId, name, tag}],
   teams: [{teamId, teamName, guildIds: string[],
            comps: [{id, name, gameMode, notes, partyLines, categories, buildIds, buildColors, updatedAt,
                     builds: {<buildId>: <build body without any key starting with "published">}}]}]}
  ```
  `guilds` lists only the caller's guilds that have at least one link (name/tag from `team_guilds`).
- CORS on every `/guild-comps` response including errors: `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: X-GW2-Token`, `Access-Control-Allow-Methods: GET, OPTIONS`, `Access-Control-Max-Age: 86400`. `OPTIONS` → 204.
- KV cache in `env.SYNC_RL`: key `g2c:<sha256Hex(token)>`, value JSON guild id list, `expirationTtl: 600`.
- Rate limits: 30/min per token hash, 120/min per `cf-connecting-ip`.

- [ ] **Step 1: Write failing tests:**
  - missing header → 401 `unauthorized` "Add a GW2 API key in AxiDPS."; GW2 401 → 401 `invalid_token` (Review Focus 1).
  - account in guild G, team T linked to G with active comp C (two builds in T) → C returned with both builds; inactive comps absent; `publishedKey` absent from build bodies.
  - team linked to two of the caller's guilds → team listed once, `guildIds` has both (Review Focus 4).
  - a build moved out of T after activation → missing from `builds`, still in `buildIds` (Review Focus 3).
  - a build from another team U with the same id string is not returned.
  - second call within 10 min does not call `fetchImpl` again (count calls).
  - `OPTIONS` → 204 with the CORS headers; 200 response carries them too.
- [ ] **Step 2: Run** `npm test -- tests/unit/worker-sync-guild-comps --maxWorkers=2` — FAIL.
- [ ] **Step 3: Implement.** One query joins `team_guilds` (guild in list) → `active_comps` → comp `items`; then one `IN (...)` query per team for its build ids.
- [ ] **Step 4: Run** all worker tests: `npm test -- tests/unit/worker-sync --maxWorkers=2` — PASS.
- [ ] **Step 5: Commit** `feat(sync): guild-comps endpoint for AxiDPS`

---

## Part 2 — AxiForge desktop (same branch)

### Task 5: GW2 key, guild links and active comps in main + preload

**Files:**
- Create: `src/main/gw2Account.js`
- Modify: `src/main/syncApi.js`, `src/main/index.js` (IPC), `src/preload/index.js`
- Test: `tests/unit/gw2Account.test.js`, `tests/unit/syncApi.test.js`

**Interfaces:**
- Produces in `gw2Account.js`:
  - `async checkKey(key, fetchImpl) -> {ok: true, accountName} | {ok: false, reason: "refused" | "no_account_permission" | "unavailable"}` — `/v2/tokeninfo` must list `account`, then `/v2/account` for the name.
  - `async listMyGuilds(key, fetchImpl) -> [{id, name, tag}]` — `/v2/account` guilds, each resolved via `/v2/guild/:id`.
  - `async subtoken(key, fetchImpl) -> string` — `/v2/createsubtoken?permissions=account&expire=<now+5 min ISO>`; this is what main sends to the Worker on link, never the key itself.
- Produces on `SyncApi`: `listTeamGuilds(teamId)`, `linkTeamGuild(teamId, guildId, gw2Token)`, `unlinkTeamGuild(teamId, guildId)`, `listActiveComps(teamId)`, `setCompActive(teamId, compId)`, `clearCompActive(teamId, compId)` — paths as in Tasks 2–3.
- Key stored as `gw2ApiKey` in the auth blob via `store.updateAuth` (encrypted with the existing safeStorage path).
- Preload (`window.axiforge…` alongside the Teams block): `gw2KeyStatus() -> {set, accountName}`, `setGw2Key(key) -> checkKey result` (stores only when ok), `clearGw2Key()`, `myGuilds()`, `listTeamGuilds(teamId)`, `linkTeamGuild(teamId, guildId)`, `unlinkTeamGuild(teamId, guildId)`, `listActiveComps(teamId)`, `setCompActive(teamId, compId, on: boolean)`.

- [ ] **Step 1: Write failing tests:** `checkKey` refuses a key whose tokeninfo lacks `account` (`reason: "no_account_permission"`); `listMyGuilds` maps names/tags; `subtoken` asks for `permissions=account`; each new `SyncApi` method hits the right method + path (follow existing `syncApi.test.js` style); `linkTeamGuild` body is `{guildId, gw2Token}`.
- [ ] **Step 2: Run** `npm test -- tests/unit/gw2Account tests/unit/syncApi --maxWorkers=2` — FAIL.
- [ ] **Step 3: Implement**, then the IPC handlers (`gw2:*`, `teams:guilds`, `teams:link-guild`, `teams:unlink-guild`, `teams:active`, `teams:set-active`) and preload entries.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: GW2 key, guild links and active comps plumbing`

### Task 6: Copy outside builds into the team

**Files:**
- Create: `src/main/compTeamBuilds.js`
- Modify: `src/main/index.js` (IPC `comps:copy-builds-into-team`), `src/preload/index.js` (`copyCompBuildsIntoTeam(compId)`)
- Test: `tests/unit/compTeamBuilds.test.js`

**Interfaces:**
- Produces:
  - `outsideBuildIds(comp, builds, folders, teamRootFor) -> string[]` — ids in `comp.buildIds` whose build's team root differs from the comp's (personal builds count as outside).
  - `rewireCompBuildIds(comp, idMap: {[oldId]: newId}) -> comp` — new comp object with ids replaced in `buildIds`, every `partyLines[].slots`, `buildColors` keys and `categories[].buildIds`.
  - IPC `comps:copy-builds-into-team(compId) -> {copied: number}` — for each outside build: save a copy (new id, title unchanged, `folderId = comp.folderId`, `published*` fields cleared) through the normal build save path so Team Sync pushes it, then save the rewired comp.
  - Same check runs in renderer before Active: preload `compOutsideBuilds(compId) -> [{id, title}]`.

- [ ] **Step 1: Write failing tests:** personal build and other-team build are both outside, same-team build is not; `rewireCompBuildIds` replaces an id in all four places and leaves others alone; the input comp is not mutated.
- [ ] **Step 2: Run** `npm test -- tests/unit/compTeamBuilds --maxWorkers=2` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: copy a comp's outside builds into its team`

### Task 7: AxiForge UI — key, Guilds, Active toggle

**Files:**
- Modify: `src/renderer/modules/settings-modal.js` (GW2 API key row under Team Sync), `src/renderer/modules/team-modal.js` (Guilds section in `_renderTeamTab`), `src/renderer/modules/comps/comp-list.js` + `comps/comp-detail.js` (Active toggle and badge)
- Create: `src/renderer/modules/comps/active-comps.js` (renderer cache)
- Test: `tests/unit/activeCompsCache.test.js`

**Interfaces:**
- Consumes: preload entries from Tasks 5–6; existing `confirm-modal.js`, `choice-modal.js`.
- Produces in `active-comps.js`: `async refreshActive(teamIds) -> void`, `isActive(teamId, compId) -> boolean`, `async toggleActive(comp, teamId) -> boolean` (runs the outside-builds prompt), `onActiveChange(cb)`. Refresh after team list load, after each pull, and after a local toggle.
- Copy (exact):
  - Settings row: "GW2 API key" / "Lets you link your teams to your guilds. Needs the account permission." Saved state: "Linked to <accountName>" with Remove.
  - Team window section "Guilds" / "Players in these guilds see this team's active comps in AxiDPS." Button "Link a guild"; row "[DH] Dragon's Hoard, linked by Morph" with Remove (confirmed: "Stop showing this team's active comps to Dragon's Hoard?"). Without a key: "Add your GW2 API key in Settings to link a guild."
  - Comp toggle "Active"; personal comp: disabled with "Move this comp to a team to make it active."; outside builds prompt: "<n> builds aren't in this team. Copy them in?" buttons "Copy and make active" / "Cancel".
  - Badge in comp list: "Active".

- [ ] **Step 1: Write failing tests** for `active-comps.js` with a stubbed `window.axiforge`: toggle on a comp with no outside builds calls `setCompActive(team, comp, true)`; with outside builds and the prompt answering cancel, nothing is set; after `refreshActive`, `isActive` reflects `listActiveComps`.
- [ ] **Step 2: Run** `npm test -- tests/unit/activeCompsCache --maxWorkers=2` — FAIL.
- [ ] **Step 3: Implement** the module and the three UI spots, reusing existing modal and toggle components.
- [ ] **Step 4: Run** the test, then the whole suite `npm test -- --maxWorkers=2` — PASS.
- [ ] **Step 5: Verify by hand** against a local Worker (`npx wrangler d1 migrations apply axiforge-sync --local && npx wrangler dev --local`, app with `AXIFORGE_SYNC_BASE=http://localhost:8787/api/sync npm run dev`): set key, link a guild, mark two comps active, mark one with a personal build (copy prompt), restart the app and see state kept.
- [ ] **Step 6: Commit** `feat: link guilds and mark comps active in AxiForge`

---

## Part 3 — AxiDPS plugin (new repo `darkharasho/axidps-guild-comps`)

Copy the layout, `package.json` (`node --test`), `.github/workflows/release.yml` and `dev/` preview tooling from `~/Documents/GitHub/axidps-session-stats`. Use the `axidps-plugin` skill for the manifest and SDK details.

### Task 8: Scaffold and comps client

**Files:**
- Create: `axidps-plugin.json`, `package.json`, `.gitignore`, `LICENSE`, `compsClient.js`, `compsClient.test.js`

**Interfaces:**
- Manifest window: `{"id": "comps", "title": "Guild comps", "entry": "comps.html", "description": "your guild's active AxiForge comps, and how your build compares", "icon": "users", "open": false}`.
- Produces in `compsClient.js`:
  - `const ENDPOINT = "https://build.axi.link/api/sync/guild-comps"`
  - `async loadComps({token, fetchImpl, cache, now}) -> {state: "ok" | "no_key" | "bad_key" | "offline", data, asOf}` — `no_key` when token is null; `bad_key` on 401 (returns `cache` data with its `asOf`); `offline` on network/5xx (same); `ok` returns fresh data.
  - `trimForCache(data, keepCompId, maxBytes = 14000) -> object` — keeps every comp's `id/name/buildIds`, full `builds` only for `keepCompId`; returns `null` if still over `maxBytes`.

- [ ] **Step 1: Write failing tests:** each state above with a fake `fetchImpl`; the request sends header `X-GW2-Token` and no query string; `trimForCache` of a 40 KB response is under 14000 bytes as JSON and still has the kept comp's builds (Review Focus 1).
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `feat: comps client and cache`

### Task 9: Build matching

**Files:**
- Create: `match.js`, `match.test.js`

**Interfaces:**
- Produces: `pickBuild(comp, live, remembered) -> {buildId: string | null, choices: string[]}`
  - `live` is the `build` feed value (or `null`); `remembered` is the last manual pick for `comp.id + elite spec id`, or undefined.
  - Order: builds whose `specializations[2].id` equals `live.specializations[2].id`; else builds whose `profession` equals `live.profession`; else none (`buildId: null`, `choices: comp.buildIds`). Among several, `remembered` if it's one of them, else the first in `comp.buildIds` order.
  - `live === null` → `{buildId: remembered ?? null, choices: comp.buildIds}` (Review Focus 2).
  - Only builds present in `comp.builds` are candidates.

- [ ] **Step 1: Write failing tests** for each rule above, including two Firebrand builds with a remembered pick, and a Revenant with no matching build.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: pick the comp build for your spec`

### Task 10: Build and gear check

**Files:**
- Create: `gearCheck.js`, `gearCheck.test.js`, `gw2Lookup.js`, `gw2Lookup.test.js`

**Interfaces:**
- Produces in `gw2Lookup.js`: `createLookup({fetchImpl, cache}) -> {itemstatName(id), item(id) -> {name, type, details}}`, batching ids through `/v2/itemstats?ids=` and `/v2/items?ids=`, memoised; `cache` is a plain object the window may persist.
- Produces in `gearCheck.js`: `async diffBuild(axBuild, live, lookup) -> Difference[]` where `Difference = {area: "trait" | "skill" | "weapon" | "stats" | "rune" | "sigil" | "infusion" | "relic", slot: string, have: string | null, want: string}`. `live === null` → `[]`.
  - Slot map AxiForge → feed: `head:Helm, shoulders:Shoulders, chest:Coat, hands:Gloves, legs:Leggings, feet:Boots, back:Backpack, amulet:Amulet, ring1:Ring1, ring2:Ring2, accessory1:Accessory1, accessory2:Accessory2, mainhand1:WeaponA1, offhand1:WeaponA2, mainhand2:WeaponB1, offhand2:WeaponB2, breather:HelmAquatic, aquatic1:WeaponAquaticA, aquatic2:WeaponAquaticB`.
  - Name compare: lower-case, strip a trailing `'s`, strip leading `superior `, collapse spaces. Empty AxiForge value → not checked.
  - Traits: `majorChoices[1..3]` per line vs feed `traits`; skills: heal, three utilities (as a set), elite by id. Food and utility are not checked.
- Plugin display label for a difference: `"<Slot label>: <have or 'empty'>, build wants <want>"`.

- [ ] **Step 1: Write failing tests:**
  - a character equal to the build (stat "Berserker's" vs itemstat name "Berserker", rune "Superior Rune of the Scholar" vs AxiForge "Rune of the Scholar") → `[]` (Review Focus 5).
  - Ring2 with Berserker where Diviner's is wanted → one `stats` difference `{slot: "Ring2", have: "Berserker", want: "Diviner's"}`.
  - a missing sigil on weapon set B, a wrong grandmaster trait, a different elite skill → one difference each.
  - utilities in a different order → no difference.
  - `live === null` → `[]`.
- [ ] **Step 2: Run** `npm test` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat: compare your character with the comp build`

### Task 11: The window

**Files:**
- Create: `comps.html`, `comps.js`, `README.md`, `media/` (store icon), `.github/workflows/release.yml`

**Interfaces:**
- Consumes: `loadComps`, `trimForCache` (Task 8), `pickBuild` (Task 9), `createLookup`, `diffBuild` (Task 10); SDK `axidps.on("build")`, `axidps.gw2api.token()`, `axidps.settings`.
- Settings keys: `cache` (trimmed data + `asOf`), `lastComp`, `picks` (`{"<compId>:<eliteId>": buildId}`), `lookup` (trimmed lookup cache; drop it first if over 16 KB).
- Behaviour: load on start, every 5 min and on window shown; comp picker grouped by team (`[tag] Team name`); build tabs when `choices.length > 1`; summary "Matches" or "<n> differences"; missing build slot shows "Build not shared with the guild" (Review Focus 3); stale data shows "As of <time>".
- Copy (exact): no key "Add a GW2 API key in the hub (Accounts) to see your guild's comps."; bad key "AxiDPS's GW2 API key was refused. Check it in the hub (Accounts)."; nothing linked "None of your guilds has active comps yet."; no matching build "No build in this comp for your spec. Pick one:".

- [ ] **Step 1: Run** `npm test` — all PASS before wiring.
- [ ] **Step 2: Implement** the window.
- [ ] **Step 3: Verify** in the `dev/` preview with a recorded `build` value and a canned `/guild-comps` response (both empty-state paths, a match, a mismatch); then in AxiDPS with the developer pass against the local Worker.
- [ ] **Step 4: Commit** `feat: Guild comps window`

---

## Part 4 — Ship (stop and ask the user before each step)

### Task 12: Deploy and release

- [ ] **Step 1:** Open the AxiForge PR (`feat/guild-comps`), CI green, merge.
- [ ] **Step 2:** `npx wrangler d1 migrations apply axiforge-sync --remote`, then `npm run deploy:web`. Check: `curl -s -o /dev/null -w '%{http_code}' -X OPTIONS https://build.axi.link/api/sync/guild-comps` → `204`; without header → `401`.
- [ ] **Step 3:** AxiForge release with the guild/active features (normal release flow).
- [ ] **Step 4:** Plugin repo public, tag `v0.1.0`, submit to the registry (`build` is verified → review), store listing.
- [ ] **Step 5:** Grep every PR body, release note and README for the user's real name before publishing.
