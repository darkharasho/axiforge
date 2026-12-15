# Guild comps in game: design

Date: 2026-12-14. Status: draft for review.

## Why

A player is on a character, or swapping to one, and wants to know what the build should be,
then check whether their character matches it, without alt-tabbing to AxiForge or a website.
Comps are already kept in AxiForge teams; they need to reach the guild's players in game.

It's a personal tool. Nobody else ever sees your build or gear, not the commander, not
squadmates, not the guild, not the server.

## Goals

- An AxiDPS plugin window that lists the **active comps** of every AxiForge team linked to
  any guild you're in, with no setup beyond having a GW2 API key in the AxiDPS hub.
- It opens on the build in the comp that matches what you're playing (elite spec, then
  profession), follows you when you swap, and lets you pick another build by hand.
- A live check of your character against that build: traits, skills, gear, runes, sigils,
  infusions, relic. Each difference is shown plainly ("Ring 2: Berserker, build wants
  Diviner").
- AxiForge: any team member can link the team to a GW2 guild they're in, and mark any number
  of the team's comps as active (e.g. a zerg comp and a havoc comp at the same time).

## Non-goals

- Commander, squad or guild views of anyone's build or gear. Slot assignments.
- Editing comps or builds in game.
- An AxiForge login for players. Guild membership is the only key.
- Public comps. Only the guild's members can read its active comps.

## Anti-goals (failure even if it works)

- Your build or gear leaves your PC. The comparison runs inside the plugin only.
- Anyone outside a guild can read that guild's comps (guild ids are public, so they can't be
  the secret).
- A player has to configure anything to see their guild's comps.

## Approaches considered

1. **Extend the Team Sync Worker (picked).** New guild-link and active-comp data in D1; one
   endpoint the plugin calls with its read-only GW2 subtoken. The Worker asks the GW2 API which
   guilds that token's account is in and returns only those guilds' active comps. Keeps comps
   inside the guild with zero player setup.
2. **Public per-guild file.** AxiForge writes each guild's active comps to a public URL. Much
   less work, but guild ids are public, so anyone (enemy WvW guilds) could read them. Rejected.
3. **Through a locally running AxiForge**, like the Rotation Helper draft. Most players don't
   run AxiForge. Rejected.

## Decided

- **Who links:** any member of the AxiForge team, owner or not, to a guild they themselves are
  in (proved by their GW2 API key at link time).
- **Who sets active:** any team member. Any number of comps per team can be active.
- **Many teams, one guild:** if several teams link the same guild, the player sees all their
  active comps, grouped by team.
- **Builds outside the team:** a team comp can list personal builds or another team's builds.
  Marking such a comp active first offers to copy them into the team ("2 builds aren't in this
  team. Copy them in?"); it isn't marked active until every build is in the team. The Worker
  enforces it too: `PUT /active/:compId` refuses (409, listing the build ids) while any of the
  comp's builds isn't a live item of the same team, and `/guild-comps` only ever reads builds
  from the comp's own team. If a build later leaves the team, the comp stays active and the
  plugin shows that slot as "Build not shared with the guild".
- **Link lifetime:** a link stays until a team member removes it, even if the linker leaves
  the guild or the team. No API keys are kept on the server. *My call; the alternative needs
  stored keys.*

## Design

### Worker (`workers/sync`, served at `build.axi.link/api/sync`)

New migration `0009_guild_comps.sql`:

```sql
CREATE TABLE IF NOT EXISTS team_guilds (
  team_id    TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  guild_id   TEXT NOT NULL,          -- GW2 guild GUID, upper-cased
  guild_name TEXT NOT NULL,          -- from /v2/guild/:id (public), for display
  guild_tag  TEXT,
  linked_by  TEXT NOT NULL REFERENCES users(id),
  linked_at  TEXT NOT NULL,
  PRIMARY KEY (team_id, guild_id)
);
CREATE INDEX IF NOT EXISTS team_guilds_guild ON team_guilds(guild_id);

CREATE TABLE IF NOT EXISTS active_comps (
  team_id    TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  comp_id    TEXT NOT NULL,
  set_by     TEXT NOT NULL REFERENCES users(id),
  set_at     TEXT NOT NULL,
  PRIMARY KEY (team_id, comp_id)
);
```

"Active" is its own table, not a field in the comp body, on purpose: `CompStore` rebuilds comps
from a fixed list of fields, so an older AxiForge saving a comp would silently drop an unknown
`active` field.

Endpoints (signed-in, team members, same auth and rate limiting as the rest):

```
GET    /teams/:id/guilds                         → [{guildId, name, tag, linkedBy, linkedAt}]
POST   /teams/:id/guilds   {guildId, gw2Token}   → link; 403 unless the token's account is in guildId
DELETE /teams/:id/guilds/:guildId                → unlink (any member)
GET    /teams/:id/active                         → [compId]
PUT    /teams/:id/active/:compId                 → mark active (comp must exist, not deleted)
DELETE /teams/:id/active/:compId                 → unmark
```

Linking: the Worker calls `https://api.guildwars2.com/v2/account` with the given token, checks
`guilds` contains `guildId`, fetches the guild's name and tag from `/v2/guild/:id` (no key
needed), stores the row. The token itself is never stored or logged.

Links and active comps are not items and stay out of `/changes` and `seq`, so older AxiForge
clients are untouched. AxiForge fetches `/teams/:id/guilds` and `/teams/:id/active` when it
loads team state and after each pull, and right after its own change. *My call.*

Public endpoint for the plugin (no AxiForge session):

```
GET /guild-comps      header: X-GW2-Token: <subtoken>
→ {
    guilds: [{guildId, name, tag}],
    teams: [{
      teamId, teamName, guildIds: [...],
      comps: [{id, name, gameMode, notes, partyLines, categories, buildIds,
               builds: {<buildId>: <build body>}, updatedAt}]
    }]
  }
```

- A build body is slim: only what the plugin reads (title, profession, notes, trait lines with
  their picks and trait names, skill ids and names, gear slots, weapons, runes, sigils, infusions,
  relic, food, utility). Descriptions, icons, images and library-only fields stay out, so several
  builds fit the plugin's offline cache.
- The Worker resolves the account's guilds via `/v2/account` (the `account` scope lists them),
  then `team_guilds` → `active_comps` → `items` (comp and its builds; skip deleted).
- Cache the token → guilds lookup in KV keyed by a hash of the token for 10 minutes, so
  polling plugins don't hammer the GW2 API. Rate-limit per token hash and per IP.
- Folder grants don't apply here: marking a comp active is the act of showing it to the
  linked guilds. (Only team members can mark, and they can already read it.) *My call.*
- An unknown or expired token → 401 with a plain message; no guild links → empty lists.

### AxiForge desktop

- **GW2 API key**: a field in Settings (next to the Team Sync sign-in), needs the `account`
  permission. Stored locally with Electron `safeStorage`. Used only to list your guilds and
  to prove membership when linking. On a link request AxiForge sends the Worker a 5-minute
  `account` subtoken made from it, never the key itself. *My call.*
- **Team settings → Guilds**: lists the team's linked guilds ("[DH] Dragon's Hoard, linked by
  Morph"), with "Link a guild" (a picker of the guilds your key's account is in) and Remove
  (confirmed). Short line: "Players in these guilds see this team's active comps in AxiDPS."
- **Comps**: an "Active" toggle on each team comp (list row and comp editor), any number at
  once. Turning it on with builds outside the team shows the copy prompt (see Decided);
  copying uses the existing move/copy-to-team path. Active comps get a small badge in the comp list. Personal (non-team) comps can't be
  active; the toggle explains "Move this comp to a team to make it active."
- Wording follows sentence case and plain words.

### AxiDPS plugin (new repo, `darkharasho.guild-comps`)

Manifest:

```json
"permissions": ["build", "gw2api"],
"gw2api": ["account"],
"network": ["build.axi.link", "api.guildwars2.com"]
```

`build` is a verified permission, so the first release needs registry review.

Behaviour:

- On load and every 5 minutes (and when the window is shown), get `axidps.gw2api.token()`,
  call `GET /api/sync/guild-comps`. Keep the last good response in plugin storage so the window
  still works when the server or API is down; mark it "as of <time>".
- **No key / no linked guilds / no active comps**: one plain line each, e.g. "Add a GW2 API key
  in the hub (Accounts) to see your guild's comps." / "None of your guilds has active comps yet."
- **Comp picker**: active comps grouped by team (and guild tag). Remembers the last one opened.
- **Build pick**: from the `build` feed, choose the comp's build whose elite spec matches yours,
  else the one with your profession, else none (show the comp's build list). If several builds
  match, show them as choices and remember the last pick per comp + spec. Re-match on every
  `build` event that changes profession or elite spec; a manual pick holds until then.
- **Build view**: specializations and traits, skills, weapons, gear stats per slot, runes,
  sigils, infusions, relic, food and utility, notes. Every item that differs from your live
  character is marked; a summary at the top ("3 differences" / "Matches"). Food and utility
  aren't in the build feed, so they're shown but not checked.
- Nothing from the `build` feed is sent anywhere. The only network calls are the guild-comps
  fetch (token only) and GW2 API lookups for names and icons.

### Matching AxiForge builds to the build feed

AxiForge stores gear by name (stat package "Berserker", weapon types like "greatsword", rune,
sigil and infusion values as AxiForge's catalog keeps them); the build feed sends GW2 ids
(itemstat ids, item ids, upgrade ids). The plugin needs a mapping layer:

- Stats: itemstat id → `/v2/itemstats/:id` name; compare against AxiForge's stat names
  (normalise "Berserker's" ↔ "Berserker").
- Weapons: item id → `/v2/items/:id` `details.type`, compare to AxiForge's weapon type per slot
  (AxiForge `mainhand1/offhand1/mainhand2/offhand2` ↔ feed `WeaponA1/A2/B1/B2`).
- Runes, sigils, infusions, relic: resolve ids to items and compare in whatever form AxiForge's
  catalog stores them (ids or names; the builder checks `gw2Data` and `buildStore`).
- Traits and skills: compare ids directly if AxiForge stores ids; otherwise map via its catalog.

Cache GW2 API lookups in plugin storage; ids don't change meaning.

## Left to the builder

- Exact UI layout of the plugin window and AxiForge controls (reuse existing components; follow
  the AxiDPS usability notes in axidps `CLAUDE.md`).
- Revenant legends, ranger pets, underwater skills: check them if AxiForge stores them,
  otherwise show only.
- Ordering of comps and builds in the plugin; poll interval tuning.
- Whether `/guild-comps` returns build bodies inline or the plugin fetches them separately.
- Store listing text, icon, and the plugin's README (no screenshots, store media only).
