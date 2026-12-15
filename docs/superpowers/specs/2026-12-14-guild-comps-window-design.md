# Guild comps window: game-style layout

Date: 2026-12-14. Status: draft for review. Follows
`2026-12-14-guild-comps-in-game-design.md` (the plugin's data, matching and gear check stay as
built; this changes only what the window draws).

## Why

The Guild Comps window (`darkharasho/axidps-guild-comps`, `comps.html` / `comps.js` /
`view.js`) shows a build as text rows: "Traits", "Skills", "Gear" sections with names and red
text for differences. Players know builds by how the game lays them out: trait lines with lit
choices, a skill bar, gear around the character. The window should look like that, so a player
reads it at a glance in the shape they already know, and be much nicer to look at.

## Goals

- Two tabs under the build picker, **Build** and **Equipment**, mirroring the Hero panel.
- **Build tab**, top to bottom like the game: the skill bar (5 weapon skills, then heal,
  3 utilities, elite), then the three specialization lines (emblem, the 3 minor traits and the
  3 columns of 3 major traits, chosen ones lit, the rest dimmed).
- **Equipment tab**: armor down the left (head, shoulders, chest, hands, legs, feet), trinkets
  down the right (back, accessory 1–2, amulet, ring 1–2), weapons (set A and B) and the relic
  in the middle; runes, sigils and infusions shown on or beside their slot.
- Real game icons for traits, specializations, skills and items, loaded from GW2's render
  service.
- Differences marked on the icon itself (a red ring), plus the existing one-line notes under the
  panel ("Ring 2: Berserker's — build wants Diviner's"). Header keeps the total ("2 differences"
  / "Matches"); each tab shows its own small count.
- Hover any icon: its name, and for gear the stat, rune/sigil, and what the build wants if it
  differs. Same text works without hover (the notes list), so nothing depends on hovering.
- Food and utility, and notes: shown under the Equipment tab (food/utility) and below the panel
  (notes, collapsible), not checked, as today.

## Non-goals

- Changing data, matching, gear check, caching, the Worker, or AxiForge.
- A character model or paperdoll art. The middle of the Equipment tab is a quiet empty area.
- Copying the game's UI art (frames, borders, fonts). Only its arrangement, plus the official
  icons the GW2 API serves for third-party use.
- Underwater weapons and aquabreather (show the land bar; underwater bar as today when the feed
  says underwater).

## Anti-goals

- The window grows so big it covers the game. Target width stays about 350 px at text scale 1
  (scales with `--text-scale`); height fits a typical 1080p overlay without scrolling for the
  Build tab.
- Hover becomes the only way to learn what's wrong.
- Missing icons (offline, lookup failed) leave holes or broken-image marks.
- Player build or gear leaves the PC (unchanged rule; icon requests carry only public ids).

## Constraints

- AxiDPS plugin sandbox: images load only from manifest `network` hosts. Add
  `render.guildwars2.com` to `network` (icons' host). Pre-release, so no re-approval cost.
- `axidps.settings` 16 KB per window; the comps cache keeps ≤14000 bytes. Icon URLs are long;
  the lookup cache is already the first thing dropped when over budget.
- The Worker's slim builds carry ids and names but no icons, and no minor traits. Icons and the
  unchosen traits come from GW2 API lookups by id.
- Theme: AxiDPS theme variables (`--text`, `--line`, `--bad`, `--good`, `--accent`, …) so every
  AxiDPS theme works; sentence case, plain words, product "AxiDPS".

## Approaches

- **A. Two tabs, Build and Equipment, like the Hero panel (picked).** Full-size game layout,
  window stays narrow; one click between traits and gear.
- **B. One stacked page at a smaller size.** Everything visible at once, but small, taller, and
  the gear grid loses the game's arrangement. Rejected: less like the game, which is the point.

The user picked A, with the skill bar **above** the trait lines as in the game.

## Design

### Where the icons come from

- Specializations: `/v2/specializations/:id` → `icon`, `background`, `minor_traits` (3 ids),
  `major_traits` (9 ids, in tier order). The background is drawn faintly behind the line, like
  the game.
- Traits: `/v2/traits?ids=…` → `name`, `icon`, `tier`, `order` for the minors and all 9 majors.
- Skills: `/v2/skills?ids=…` → `name`, `icon`. Weapon skills 1–5: from
  `/v2/professions/:profession` → `weapons[<type>].skills` (slot `Weapon_1`…`Weapon_5`, with
  `offhand` / `attunement` filters left to the builder), using the build's weapon set A.
- Gear: the build stores stat names per slot, not items, so a slot shows the **player's own
  item icon** (from the build feed's item id via `/v2/items`) with the build's wanted stat. With
  no character (loading screen, character select, offline before first feed) the slot shows a
  plain empty-slot tile with the slot name on hover. Runes and sigils: the build stores ids, so
  their icons come from `/v2/items`. Relic: the player's relic icon if any, else the empty tile
  with the build's relic name.
- Each gear tile has a short label beside it with the build's wanted stat ("Berserker",
  "Diviner"), on the outer side of the armor and trinket columns, so what to wear is readable
  without hovering and without a character. *My call.*
- With no character, runes, sigils and the relic still show the build's own icons (the build
  has their ids); only the armor, trinket and weapon tiles fall back to empty-slot tiles.
  *My call.*
- All lookups go through the existing `gw2Lookup` batcher and its cache; failures give `null`
  and draw a plain tile with the name as text, never a broken image.

### Marks

- A difference rings its icon in `--bad`. Matching chosen traits are lit with the accent; the
  unchosen majors dim.
- Wrong trait line (whole line differs): the line's emblem is ringed and its picks are drawn
  as the build wants them.
- The live-null rule stays: on a loading screen the build stays, marks and counts hide.

### Layout sketch

```
[DH] Zerg comp ▾                     2 differences
[Firebrand] [Firebrand (heal)]
[Build 2] [Equipment]
 ┌ 1 2 3 4 5 │ H  U U U  E ┐          ← skill bar
 (Radiance)  ◆ ▢▣▢ ◆ ▢▣▢ ◆ ▣▢▢        ← line: emblem, minors, majors
 (Honor)     ◆ ▢▣▢ ◆ ▣▢▢ ◆ ▢▢▣
 (Firebrand) ◆ ▣▢▢ ◆ ▢▣▢ ◆ ▢▢▣
 • Utility 2: Stand Your Ground! — build wants Sanctuary
 ▸ Notes
```

### Files

- `comps.html`: new styles for tabs, skill bar, trait lines, equipment grid, tooltip.
- `view.js`: pure layout model — `buildTabModel(axBuild, live, diffs, lookups)` and
  `equipmentTabModel(…)` returning slots with `{icon, name, wanted, off}`; tested.
- `comps.js`: draws the models, the tab switch (remembered per window in settings), hover.
- `gw2Lookup.js`: add specializations, professions and trait/skill/item icon fields.
- `axidps-plugin.json`: add `render.guildwars2.com` to `network`; `media/thumb.png` and the
  dev preview scenes updated to the new look.

## Also decided

- One fixed width for both tabs (about 350 px × `--text-scale`), so switching tabs never
  resizes the overlay window; icons are sized to fit it. *My call.*

## Left to the builder

- Exact sizes, spacing, and how minor traits draw (diamonds or small icons).
- Tooltip implementation (custom element vs `title`), as long as it works in AxiDPS's overlay.
- Weapon skill selection details (offhand/attunement/legend variants); fall back to empty
  tiles where the API can't say.
- Whether the tab choice is remembered per comp or per window.
