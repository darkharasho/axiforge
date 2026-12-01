# Backlog

Running list of one-off reports and feature ideas so nothing gets lost between
sessions. Newest at the bottom of each section. Check items off as they ship;
leave the entry in place with its outcome so we don't re-litigate it.

Status key: `[ ]` open · `[x]` done · `[~]` in progress · `[?]` needs repro steps

---

## Bugs

- [ ] **Published builds lose WvW/PvP fact splits** (found fixing #348).
  `buildPublish.js` enriches stored skills/traits with `facts` and
  `traitedFacts` only, so the published viewer's boon coverage reads PvE facts
  for WvW/PvP builds (e.g. Feverish Pulse alacrity, and Shadestep's traited
  alacrity on Grasping Shadows, which the engine now filters by the trait's
  `wvwFacts`/`pvpFacts`). Carrying the split arrays changes payloads and the
  publish fingerprint, so it needs a look at stale-status churn first.

- [ ] **Team publish home: follow-ups** (design:
  `docs/superpowers/specs/2026-10-08-team-publish-home-design.md`). Worker and
  migration 0008 deployed 2026-10-08 (version ed0ff606); all 6 prod teams
  have a target. The client side ships with the next release.
  - A personal comp that links a never-published team build uploads that build
    under the personal owner (`planCompMembers`); the team build then moves on
    its next publish. Better: link it unpublished-skip, or publish it to the team.
  - Org targets: members are added as repo collaborators only when the owner is
    an admin of the org's repo. Inviting them to the org itself
    (`PUT /orgs/{org}/memberships/{user}`) is not done.
  - Moved pointers don't chain through an org host (see design "Limits").

- [x] **Phantom build row floats over every library view.** Switching between All
  Builds and the Archive left a build row pinned at its old screen coordinates,
  on top of whatever you navigated to, until restart.
  *Cause:* SortableJS drags a clone of the row parented to `<body>`
  (`forceFallback` + `fallbackOnBody`) and only removes it inside `if (evt)` in
  `_onDrop`. `destroy()` calls `_onDrop()` with no event and then nulls the
  reference, so a render landing mid-drag stranded the clone with no handle left
  to remove it. *Fix:* sweep `body > .lib-drag-fallback` wherever we destroy —
  `src/renderer/modules/library/drag-drop.js`. Covered by
  `tests/unit/renderer/library-drag-ghost-strand.test.js`.

- [x] **Breadcrumb claimed you were at the library root while showing the Trash
  or the Archive.** `renderBreadcrumb()` had no branch for those two folder
  types and fell through to the generic tail. *Fix:* `library/toolbar.js`.

- [x] **Opening an imported comp took the whole comps page down.**
  `renderPartyLine` read `buildId.length` off a party slot, and
  `toImportedComp` deliberately mapped unresolvable slots to `null` — one null
  and `renderCompDetail` threw, leaving a blank page with no recovery short of
  restarting. *Fix (source):* `slots` is dense everywhere else in the app, so
  drop unmappable entries rather than nulling them —
  `src/main/axiLinkImport.js`. *Fix (defence):* draw a hole as an empty slot —
  `comps/comp-detail.js`. Covered by `tests/e2e/specs/comp-slot-holes.spec.js`.

- [x] **Toolbar controls were live but inert in the Trash and the Archive.**
  Search, sort, the view toggle and New/Import/Export all rendered in views that
  bypass the list renderers entirely. Typing in the search box set
  `state.buildSearch` with no visible effect, then the library came back
  filtered for no apparent reason. *Fix:* breadcrumb only in those two views —
  `library/toolbar.js`.

- [x] **Error toasts got the same 2 seconds as "Build copied!".** Often the only
  account the user gets of why an action did nothing. *Fix:* errors and warnings
  now get the 6s Undo window — `library/toast.js`.

- [x] **Right-click → Rename did nothing in the Columns view.**
  `startInlineRename` knew four title classes and `.lib-col__name` was not one of
  them, so it resolved `null` and the view just repainted. *Fix:*
  `library/library.js`. Covered by `tests/e2e/specs/library-columns.spec.js`.

- [x] **Right-click → Rename did nothing on the Comps page.** It called
  `window.prompt()`, which Chromium in Electron does not implement — it returns
  `null` and logs "prompt() is and will not be supported". *Fix:* use
  `prompt-modal.js` like the rest of the app — `comps/comps.js`. Guarded by
  `tests/unit/renderer/no-native-dialogs.test.js`.

- [x] **A slight click-and-wobble moved builds and comps.** SortableJS defaults
  `fallbackTolerance` to 0, so with `forceFallback` a one-pixel drift started a
  real drag. *Fix:* 8px threshold in `library/drag-drop.js` and
  `comps/comp-drag-drop.js`.

- [x] **Shift-selecting several builds and dragging them out of a folder moved
  only one, in the Columns view.** Every drop path that goes through a hover
  target honoured the multi-selection; the plain SortableJS branch did not — and
  a `.lib-col` is neither inside a `[data-folder-id]` nor a nav target, so every
  column-to-column drag lands in exactly that branch. *Fix:*
  `library/drag-drop.js`. Covered in
  `tests/unit/renderer/library-drag-drop-refresh.test.js`.

- [x] **Windows: the titlebar cut into the library tab in the left nav.**
  `.app-layout` cleared the fixed titlebar with `margin-top`, and an adjoining
  top margin collapses out through a parent with no top padding or border — so
  the 42px landed on `<body>`, made `<html>` taller than the viewport, and let
  the whole document scroll up under the titlebar. A second copy of the height,
  written as `40px` in four places against a 42px bar, made it 2px worse again.
  *Fix:* `body { padding-top: var(--titlebar-h) }`, one `--titlebar-h` variable,
  no `margin-top` — `styles/base.css`, `styles/layout.css`. Covered by
  `tests/e2e/specs/library-columns.spec.js`.

- [?] **Deleting a comp temporarily removes a build from the main library page
  until refreshed.** Not reproduced from the two obvious paths (delete from the
  library root, delete from the Comps page) — builds stayed put in both.
  A defensive fix went in for the case that would produce exactly this symptom:
  deleting or archiving the comp you are standing *inside* left
  `state.currentFolder` naming a record that no longer resolves, so
  `getVisibleBuilds()` returned an empty list until you navigated away
  (`handleDeleteFolder` has always stepped out for this reason; the comp paths
  never did). **Needs the view mode and exact steps to confirm that was it.**

- [x] **Columns view duplicates columns / gets out of whack.** The column stack
  is a path relative to column 0, and nothing kept the two in step. Drill into
  "Raids", then click Raids in the sidebar: column 0 becomes Raids' contents
  while the stack still says "Raids next", so the same column renders twice. A
  selected id that stopped resolving (deleted, trashed, archived, removed by a
  teammate's sync) left an empty column with nothing to click that would clear
  it. *Fix:* reset the stack when the navigation context changes and prune
  entries that no longer resolve — `library/content.js`. Covered by
  `tests/unit/renderer/columns-view-stale-stack.test.js`.

- [x] **A comp moved into a nested team folder vanished from the library and
  never appeared for the team.** Reported 2026-09-06: create a comp locally, add
  builds, drag it into a folder two levels deep in a shared team folder, confirm
  the "these builds will move too" prompt — and the comp and its builds
  disappear locally while nobody else ever sees them.
  *Cause (two halves, both needed):*
  - **The client believed it could write where it could not.** The team's rules
    were a *blanket* grant (`everyone: read`) on the parent folder, so the
    nested folder inherited read-only. The grant mirror is only re-read when the
    server asks for a resync — which a grant *change* triggers, but grants that
    already existed when you joined do not. A member who joined afterwards was
    told the member default ("write") everywhere, so the move was accepted, the
    comp and its builds were written into the team folder locally, and the
    server refused the upload with 403.
  - **The refusal then ate the data.** `_flushEntry` drops a FORBIDDEN entry
    *and* its recorded version, so the items sat in a team folder with no server
    copy and no outbox entry. `_pruneUnseen` — which exists to apply deletions
    the change log can no longer name — could not tell that from "the team
    deleted this", and trashed them on the next resync. The gap was documented
    in that function and left unfixed; this is the report it produced.
  *Fix:* `src/main/teamSync.js`. A prune may only touch items with a recorded
  version — an item the server never had cannot have been deleted there, so a
  refused upload stays on disk (spec §5). And `joinTeam` now fills the grant
  mirror, so the move is refused up front with the real reason instead of
  succeeding locally and failing silently a second later; `listTeams`' seeding
  guard counts blanket grants too, so an all-blanket team stops re-fetching on
  every reconcile. Covered by `tests/unit/teamSync.pull.test.js` ("a refused
  upload is not a deletion") and `tests/unit/teamSync.grants.test.js`
  ("joining a team reads the grants that were already set"). A resync also
  re-queues a never-uploaded item once its folder is writable again — the outbox
  entry the 403 dropped is gone, so nothing else would ever retry it, and the
  items already stranded by this bug stay stranded otherwise.
  *Follow-up from the same report — "we shouldn't be destructive with local data
  unless the server actually said 200":* audited every path in `teamSync.js` that
  removes local data. There are two, both staging into the 30-day trash rather
  than destroying: an incoming tombstone (which only exists inside a successful
  `changes` response — any non-200 throws before anything is applied) and the
  resync prune. The prune is the only one that acts on INFERENCE — absence read
  as deletion — so it now refuses an answer that accounts for none of a team we
  hold synced items for. An empty or truncated 200 (server bug, half-restored
  database, bad deploy) is indistinguishable from "the team deleted everything",
  and tombstone purging cannot produce that: a real mass delete arrives as real
  tombstones. The refusal surfaces as a toast saying nothing was removed, and the
  next pull tries again — stuck is recoverable, pruned is not.
  *Second follow-up — "I don't even want it trashed":* inference removed
  entirely. The prune no longer decides anything from the walk; the walk only
  decides which ids are worth asking about. A new `POST /teams/:id/items:verify`
  answers per id from that id's own row — `live` (keep it), `deleted` (the
  tombstone is right here), `hidden` (it exists, your grants no longer let you
  read it) or `missing` (no row at all: a tombstone the retention window purged).
  Only those last three authorise removal. An id the server gives no verdict for
  — an outage, a 5xx, a rate limit, a partial answer, a Worker too old to have
  the route — leaves the local copy exactly where it is, with a toast saying so.
  Ordering matters at release: deploy the Worker before shipping the client, or
  every client prunes nothing until it is (which is the safe failure, but it is
  still staleness). Covered by `tests/unit/worker-sync-grants.test.js`
  ("verifying what became of an item") and `tests/unit/teamSync.pull.test.js`
  ("nothing is removed when the confirmation never arrives").
  *Verified against production:* the team in the report had `everyone: read` on
  the parent and no grant on the nested folder, and a full-stack test (real main
  process + real Worker over a D1 shim) reproduced the vanish exactly, then went
  green on the fix.

- [ ] **Publish loads note-referenced cross-profession catalogs without the
  build's game mode.** `loadCrossProfessionCatalogs(notes, profession,
  getProfessionCatalog)` (`src/main/buildPublish.js`) calls
  `getProfessionCatalog(p, lang)` with no game mode, at both publish call sites
  in `src/main/index.js` (~1680 single build, ~1859 comp members), while the
  build's own catalog is fetched for `build.gameMode`. A WvW build whose notes
  mention another profession's `@[skill:..]`/`@[trait:..]` gets that entry's
  PvE facts in the published notes. Pre-existing (not from the payload-shrink
  branch); affects notes skill/trait lookups only, not boon coverage. Fix: pass
  the game mode through to `getProfessionCatalog`.

- [ ] **Renderer build links ignore `publishedOwner`.** `resolvePublishedUrl`
  (`src/renderer/modules/render-pages.js`) builds the owner from the folder's
  `shared`/`orgName` walk and `onboarding.targetOwner`, while the main process
  (`publishedOwnerFor`, `shortUrl.js`) and the publish queue's
  `publish:get-link` use the receipt's `publishedOwner`. A build published by
  a team or another account can get a link to the wrong site from the editor's
  share dropdown. Copy link already goes through `publish:get-link`; the share
  dropdown's "Published Link" item still uses the renderer path. Out of scope
  for publish on save (spec 2026-10-07).

- [ ] **Desktop import of a published link still reads `/main/`.**
  `dataBases()` in `src/main/axiLinkImport.js` mirrors the old
  `resolveDataBase`, so importing a link right after its owner saved can get
  the version from up to ~5 minutes earlier. The viewer now pins to the newest
  commit (`pinnedRawBase`, `src/site/rawBase.js`); the importer could do the
  same.

- [x] **One new item held every save for minutes.** The publish round waited
  up to 180 s for the Pages deploy whenever a commit held a new item or a new
  viewer. Rounds run one at a time and items settle only when their round
  ends, so a save on one site showed "publishing" for 4+ minutes behind
  another site's deploy. *Fix:* the round only checks the commit's raw data;
  the `?b=` link opens on the existing viewer from then on. Whoever hands out a
  link that needs the deploy waits for exactly that page: Discord share and
  Copy Discord text for new `/r/` pages, Copy link for a brand-new site
  (`src/main/pagesLive.js`).

- [ ] **"Keep theirs" leaves no way to copy the teammate's link.** After the
  owner prompt's Keep theirs, the build's Copy link button and library item
  only offer "Publish my copy". Copy link should also give the teammate's
  published link.

- [ ] **Publish-queue owner choices are never pruned.** `_choices` in
  `src/main/publishQueue.js` keeps entries for deleted builds and comps, so
  `publish-queue.json` grows over time. Prune them on load against the
  current build and comp ids.

- [ ] **"Sign in to publish" lasts only one round.** `readSession`
  (`src/main/index.js`) clears the token on a 401, so the next round pauses as
  `"disconnected"` and the button reads "Set up publishing". Setup signs the
  user in first, so it still recovers; the label is just less specific.

- [ ] **Every publish round asks GitHub who the user is.** `getPublishSession`
  → `readSession` → `getViewer` makes a live `/user` call per round, and each
  window focus resumes held items with a fresh round. Use the cached
  `auth.viewer` and check only when a call comes back 401.

- [ ] **The bulk publish prompt skips team-only publishers.**
  `maybeShowBulkPublishPrompt` (`src/renderer/modules/publish-prompts.js`)
  needs a personal site (`repoReady`). Someone who only publishes through a
  team never sees it, though their team items would publish. Counting only
  the items with a ready target would fix both this and offering personal
  items that would just wait for setup.

- [ ] **Arcane Lightning counts as a permanent +150 Ferocity.** The trait's
  AttributeAdjust fact goes into the baseline, but the bonus only lasts 15s
  after an arcane skill. Fix the same way as Deadly Strength (#345): add a
  `stackingBuffStats` override for `trait:263` and a single-stack entry in
  `STACKING_TRAIT_BUFF_DEFS`.

- [ ] **Bolstered Bonds (Conduit minor, trait 2331) adds no stats.** It should
  add stats for both equipped legends (`editor.selectedLegends`, ids
  Legend2/3/4/6/8). PvE: Assassin 75 Power/Ferocity, Dwarf 150
  Toughness/Vitality, Demon 75 Condition Damage/Expertise, Centaur 150 Healing
  Power/Concentration, Entity 75 to all. WvW halves the Dwarf, Centaur and
  Entity values (Entity is 50). Cosmic Wisdom doubles them. A prototype was
  built during #345 and dropped, because we decided not to keep our own list
  of buffs.

## Features

- [x] **Comp history.** Builds have carried a full "who changed what" since the
  shared-folder work; comps carried nothing. Shipped: `CompHistoryStore` (the
  storage half now shared with builds via `historyStore.js`, because the two
  were the same logic and would have drifted), `summarizeCompChange` — which
  *names* the builds that moved rather than counting them, since "party lines
  changed" tells a teammate nothing they can act on — entries on `comps:save`,
  on a teammate's edit and on a teammate's delete, `comps:get-history` /
  `comps:revert`, a **View History** item on the comp context menu, and comp
  entries merged into the folder timeline alongside build ones. Covered by
  `tests/unit/compHistoryStore.test.js` (15), `teamSync.pull.test.js` and
  `tests/e2e/specs/comp-history.spec.js`.

- [x] **Tags on comps, shown on the comp view.** Done 2026-09-05. The store and
  the published SPA already carried `comp.tags`; the desktop had a tag *filter*
  and a bulk popover, but nowhere to tag one comp, and the detail's tag row
  returned `""` when a comp had none — so the only way to add a comp's first tag
  was to leave the comp, select it in the list, and use the bulk bar.
  - The popover was lifted out of `comp-list.js` into `comps/comp-tags.js`, which
    now owns the whole comp tag UI — the pill row and the editor together. It
    still edits a *set*, because "tag these three" and "tag this one" are one
    operation with a different list length; a box is checked only when every comp
    in the set carries the tag.
  - The detail row is always drawn now. Each pill gets a remove that appears on
    hover, and a dashed **+ Add tags** / **+ Tag** button opens the popover.
    **Edit Tags** is on the single-comp context menu too, anchored at the cursor.
  - `loadComps()` now re-points `state.activeComp` at the freshly loaded record.
    Every callback reloads the list and the detail renders from `activeComp`, so
    without it a tag added from the detail vanished on the very next render.
    That was latent for every non-detail edit path, not just tags.
  - Covered by `tests/unit/renderer/comp-tags.test.js` (16).

- [x] **Dedupe on import.** Done 2026-09-05. Importing three comps from the same
  squad left three copies of the same Firebrand — a published comp carries every
  build it references, and nothing ever asked whether you already had them.
  - **Identity is the share code.** `src/main/buildDedupe.js` fingerprints a
    build with `encodeShareCode`, which is already the app's definition of what
    a build *is* (profession, mode, traits, skills, gear, runes, sigils,
    infusions, relic) and deliberately carries none of what two people
    reasonably differ on — title, notes, tags, folder. Hand-rolling a field list
    would only have given the codec something to drift away from.
  - One question, not one per build: "use the ones I have" or "import copies
    anyway", naming both titles so you can see what you are choosing between. A
    checklist of five identical Firebrands is a worse way to ask.
  - Wired into both paths that bring builds along with a comp: published links
    (`builds:preview-axi-link` → `builds:commit-axi-import`, with the assembled
    records held under a token because the local ids are minted during the fetch
    and a second fetch would mint different ones) and comp share codes
    (`comps:preview-share-code`, no token — a code decodes locally and
    deterministically, so the commit just decodes it again). A *build* link that
    matches writes nothing at all and opens the copy you already have.
  - Two guards worth knowing about. Trashed and archived builds are never
    reused, or you get a comp full of builds you cannot see. And importing into
    a **team** folder only reuses builds already inside that same team — pointing
    the comp at a build outside it would leave every teammate with a comp
    referencing a build they do not have.
  - `hideToast()` is now exported: a "loading" toast has no dismiss timer, so
    backing out of the duplicate question would have left "Importing…" on screen
    forever.
  - Covered by `tests/unit/buildDedupe.test.js` (19) and
    `tests/unit/renderer/import-dedupe.test.js` (16).
  - **Still open:** the `.axicode` file import matches on *id* only, so a file
    from someone else's library re-imports content you already have as fresh
    copies. Same module applies; it needs the renderer to fingerprint in batch
    over IPC, and its conflict modal is per-item rather than one question.

- [x] **Per-folder team permissions.** Done 2026-09-05. Built and tested,
  **not yet deployed** — migration `0003_folder_grants.sql` and a
  `wrangler deploy` still need your go-ahead.
  - A teamspace had exactly two settings for a person — `owner` (do anything) or
    `member` (write anything, delete only your own) — which is one decision for
    the whole library. A squad wanting an officers-only folder or a read-only
    reference section had no lever but making somebody an owner of everything.
  - **A grant covers a folder and everything inside it, and the nearest one
    walking up from an item wins.** Levels are `none` / `read` / `write` /
    `delete`. A grant on the team's *own id* is that person's team-wide default,
    which is how "read-only across the whole team" is written down — the root
    folder is not a synced item, so there is nowhere else to hang it.
  - `none` is enforced by **filtering the changes feed**, not just by refusing
    writes: hiding a folder is the thing people actually ask for. Losing read
    access produces no item event at all, so a grant edit stamps the team's seq
    onto that member (`memberships.grants_seq`) and their next incremental pull
    is told to resync — the same mechanism `purged_seq` already used. The
    re-pull's existing `_pruneUnseen` then stages the now-invisible items in the
    local trash.
  - **A team with no grants runs exactly the queries it ran before.** Owners and
    ungranted members take an `unrestricted` fast path that skips the per-item
    checks and never loads the folder tree.
  - Owners are deliberately not grantable: an owner can take any grant back in
    the same breath, so a level set against one would be a lie. The API says so
    rather than storing it.
  - Two rules kept from before, now layered: the creator clause (a member may
    clean up after themselves) survives, but requires `write` — a folder you
    have been made read-only on should not still let you destroy your own
    contributions to it. And a folder delete is all-or-nothing on the cascade;
    half-deleting somebody's subtree is worse than refusing.
  - An item you cannot see answers **404, not 403**. A 403 would confirm it
    exists, which is the one thing hiding it was for.
  - Client mirrors the rule (`src/main/folderAccess.js`) so an edit is refused
    *before* it is written locally and queued — otherwise the user is told
    "saved" and then "forbidden" some seconds later. The mirror is refreshed on
    resync, which is exactly and only when a grant changed.
  - UI is the **Access** section of the Share dialog: open Share… on a team
    folder and each member gets a level, scoped to that folder (or the whole
    team at the root).
  - Covered by `tests/unit/worker-sync-grants.test.js` (35),
    `tests/unit/folderAccess.test.js` (15),
    `tests/unit/teamSync.grants.test.js` (15),
    `tests/unit/renderer/folder-access.test.js` (14), plus the extended
    `teamGuards` tests.
  - **Now done (2026-09-06):** the library greys out what a read-only member
    cannot do, instead of letting them find out by being refused.
    `src/renderer/modules/library/access.js` is the one place the UI asks — it
    is a lookup over the `teams:access` map, not a second copy of the rule, so
    it cannot drift from `src/main/folderAccess.js`. `loadTeamState()` fetches
    the map after the folders (it is keyed by folder id). Applied to the
    context menu (build, comp, multi-select, folder and empty-area), to the
    toolbar's New and Import, and to the drag hover highlight, which now marks
    a read-only drop target `is-invalid` rather than letting the item snap back
    after a toast.
    - `delete` vs `write` is deliberately *not* modelled: the extra thing a
      delete grant buys you is removing a **teammate's** work, and the renderer
      cannot tell whose is whose. That is the server's creator rule, which still
      answers it — so a write-level member keeps a live Delete for their own
      builds.
    - Gated on what main actually enforces, nothing more: `pinned`, `sortOrder`
      and the archive stamps are `BUILD_LOCAL_FIELDS` — they never leave the
      machine, so Pin and Archive stay live in a read-only folder. Export and
      View History stay live too; they only read.
    - Found on the way: `.lib-ctx-item--disabled` shared a rule with
      `--header`, so every disabled menu item inherited `pointer-events: none`
      — which suppresses the `title`. The greyed share-gate items could not say
      *why*. The two rules are split now, and the icon no longer stays danger-red
      on a refused Delete.
    - Covered by `tests/unit/renderer/library-read-only-access.test.js` (18) and
      `tests/unit/renderer/library-toolbar-read-only.test.js` (3).
  - **Also worth knowing:** an item you lose read access to lands in your local
    trash (via the resync prune), attributed as a teammate's delete. Its "Put
    Back" will be refused by the server. Honest, but the wording is wrong for
    what actually happened.

- [x] **Deploy per-folder team permissions.** Live on 2026-09-05.
  `0003_folder_grants.sql` applied to remote D1 through the Cloudflare MCP (the
  wrangler token still lacks D1 permissions — `migrations apply --remote` fails
  with code 7403), with the `d1_migrations` ledger row inserted by hand so a
  future `migrations apply` does not re-run it. `npm run build:web` then
  `wrangler deploy` — version `c36840ad`. Verified: `memberships` carries
  `grants_seq`, `folder_grants` exists, and `GET /api/sync/teams/:id/grants`
  answers 401 where an unknown sibling route answers 404.

- [x] **Shared team trash.** Deployed — `0002_team_trash.sql` is applied to
  remote D1.
  - `0002_team_trash.sql` adds `deleted_at` / `deleted_by` / `delete_batch`.
  - A delete keeps its body instead of `body = NULL`, so the content survives
    for the 30 days `purgeTombstones` already kept the tombstone. `itemWire`
    still sends `body: null` for tombstones, so the changes feed is unchanged
    and clients pay nothing for it.
  - `GET /teams/:id/trash` lists one row per thing somebody actually deleted (a
    batch root is a row whose `delete_batch` is its own id, so a folder delete
    is one row and not twenty), with who removed it, how much rode along, and
    `canRestore` — the client cannot work the rule out itself, and a Put Back
    that answers 403 is worse than one that explains itself.
  - `POST /teams/:id/trash/:itemId/restore` restores the whole batch as ordinary
    writes, so it reaches every client through the normal changes feed. Allowed
    for the owner, the item's creator, or whoever deleted it.
  - `purgeTombstones` now measures from `deleted_at` (COALESCEd with
    `updated_at` for pre-migration rows) — a restore bumps `updated_at`, so the
    old basis would have reset the retention clock.
  - Client: `syncApi.listTrash/restoreItem`, `teamSync.listTeamTrash/
    restoreFromTeamTrash`, `teams:trash` / `teams:trash-restore`, and a
    "Deleted from a shared folder" section in the Trash view. The restore also
    clears the LOCAL trash stamp first — `upsertBuild` carries it over on
    purpose, so without that the pull would write the body onto a record that
    stays invisible.
  Covered by `tests/unit/worker-sync-trash.test.js` (11),
  `tests/unit/renderer/library-trash-view.test.js` and
  `tests/e2e/specs/team-delete-undo.spec.js`.

- [x] **Deploy the shared team trash.** Done 2026-09-05: migration
  `0002_team_trash.sql` applied to remote D1 through the Cloudflare MCP (the
  wrangler token lacks D1 permissions), with its `d1_migrations` ledger row
  inserted by hand so a later `wrangler d1 migrations apply` doesn't re-run it.
  Worker `axiforge-playground` deployed at version `22e80437`. Note this Worker
  is shared with the Playground SPA, so `wrangler deploy` also republishes
  `dist/web` — run `npm run build:web` first or you roll build.axi.link back.

- [x] **A back button when viewing a build.** Done 2026-09-05. The editor
  subnav grows a back button that names where the build was opened from — the
  folder ("Raids"), the comp ("Zerg Frontline"), or plain "Library"/"Comps" —
  and returns there. The origin is captured in `navigateToPage()` rather than at
  each call site, so every route into the editor (a library card, a comp slot,
  an import, the left nav) gets it without opting in; the label is a snapshot,
  because the folder or comp it names can be renamed or deleted by a teammate's
  sync while you edit. Rules live in `modules/editor-return.js` so they can be
  tested without booting Electron (`tests/unit/renderer/editor-return.test.js`).
  Hidden on the web playground — the editor is the whole app there.

- [x] **Say what changed in the incoming-sync popup.** Done 2026-09-05. The
  toast shown when a teammate's change lands on a build you have unsaved work in
  now names who changed it and what they changed — "vette changed this build —
  notes updated." The description is computed in `teamSync._applyItem` and
  carried on the `sync-status` event, because that is the only place it can be:
  the pre-change record is gone the moment the upsert lands. It reuses the
  `summarizeBuildChange()` the history entry already builds there, so the toast
  and the history row cannot drift. Wording lives in
  `renderer/modules/sync-summary.js` (tested without Electron): the history
  panel's full "; "-joined list is cut to the first two clauses with a
  "(+N more)" count, since a toast cannot carry a paragraph. Toasts also gained
  a max-width and wrapping — they were `white-space: nowrap` with no bound, so
  any sentence-length toast ran off both window edges.

- [x] **Record deletes in history, and allow undelete from history for shared
  folders.** Deletes were not recorded at all, and a teammate's delete was
  strictly worse than your own: `builds:delete` stages your copy in the Trash
  (30 days, history kept until purge), but a tombstone arriving over sync went
  through `teamSync._applyTombstone`, which called the raw
  `buildStore.deleteBuild` (a hard filter-out of `builds.json`) *and*
  `historyStore.deleteHistory(id)` — so the build and its entire history were
  gone locally with no Trash row and no undo. Shipped:
  - an incoming tombstone now stages in the trash exactly like a local delete,
    with a folder trashing its subtree as one batch instead of clearing
    `folderId` off the builds inside it (which used to dump a teammate's folder
    contents loose into your root) — `teamSync._applyTombstone`;
  - `_applyTombstone` refuses to run without a trash wired rather than falling
    back to the destructive path;
  - it writes a **"Deleted"** history entry attributed to whoever performed it,
    with a snapshot, before the record leaves the library views;
  - `folders:get-history` includes trashed builds (it read `listBuilds()`, so a
    build vanished from its own folder's history the moment it was deleted,
    taking every earlier entry with it) and flags them `buildDeleted`;
  - `builds:revert` takes a build back out of the trash first — `upsertBuild`
    deliberately carries the trash stamp over, so a plain revert wrote a build
    nothing would draw. The history panel reads **"Bring it back"** for those.
  Putting it back re-pushes to the team, so the undelete is shared, not local.
  Covered by `tests/e2e/specs/team-delete-undo.spec.js` and
  `tests/unit/teamSync.pull.test.js`.

- [x] **Follow-up to the above: one deleted thing, one row.** Done 2026-09-05.
  Two separate problems hid behind "the trash shows it twice":
  - **The duplicate row was the renderer's.** Deleting from a shared folder puts
    the item in both lists at once — staged locally *and* tombstoned on the
    server — and `renderTrashView` drew the local list and the team list one
    after the other, so it appeared twice with two Put Back buttons doing the
    same thing. They are now matched by id and the local row wins: it is the
    richer one (a countdown, and the permanent delete of your own copy) and it
    now carries the server's attribution and restore permission, so it still
    says who removed it and still greys out Put Back when the team will not let
    you. Purge your local copy and the team row comes back on the next render,
    which is right — the team's 30 days are still running and it is again the
    only way back.
  - **The "row per item" claim was never true**, and the unit test that seemed to
    prove it fed the tombstones in an order the server does not produce.
    `deleteItem` bumps the folder's seq *before* any descendant's, so the folder
    tombstone always arrives first and `trashFolder` claims the whole subtree
    under one batch; each descendant's own tombstone then finds it already
    staged and no-ops. The test now uses the real order.
  - **What that ordering did break:** `_applyTombstone` looked the build up in
    `listBuilds()` only, so once the folder cascade had staged it there was
    nothing to snapshot and no **"Deleted"** history entry was written — the one
    delete most worth a name against it, a whole shared folder, recorded
    nothing. It falls back to the trashed list now. Same for comps.

- [x] **Configurable table columns** (Discord, ge0rge, 2026-10-08: "More Columns
  — Path, Owner, etc."). The table view's columns are now a registry
  (`src/renderer/modules/library/table-columns.js`) instead of markup repeated
  in the header and three row kinds. Right-click the header, or use its
  adjustments button, to show/hide columns, drag to reorder, or reset. Name is
  locked on. New optional columns: Path, Owner (team items only; blank outside
  a team, "You" for your own, member names fetched lazily via
  `ensureTeamMemberNames`), Published. Saved as `library.tableColumns`. Elite
  Spec and Mode became sortable through `compareBuilds`, which also replaced
  the expanded-folder copy of the sort (that copy compared `sortOrder` as
  strings). Covered by `library-table-columns.test.js` and
  `library-table-columns-view.test.js`.
  *Not done:* drag-reordering by dragging header cells directly (reorder is in
  the menu only); a Team column (Path already starts with the team root).

## Housekeeping

- [x] **The e2e suite took ~35 minutes and blocked the dev loop.** It ran pinned
  to one worker because nothing was isolated: every spec wiped a single shared
  data dir, and the sync mock's `db` is module-level singleton state that
  `resetSync()` wipes wholesale. Now each worker gets its own data dir, its own
  Electron profile and its own sync-server process (`9878 + N`) — see
  `tests/e2e/helpers/ports.js`. Full pass is ~10 min at the default worker
  count, `E2E_WORKERS` to override. Tiering is written up in `docs/TESTING.md`:
  jest (~12s) is the loop, `test:e2e:smoke` (~2min) is for a UI change worth
  eyes on, and the full suite is release-only.

- [x] **CI runs none of the three Playwright suites.** Done 2026-09-05. `ci.yml`
  gained a second job running the SPA (~25s) and playground (~18s) suites on
  every push and PR, in parallel with jest. It bakes `src/web/public/catalogs`
  first: that directory is git-ignored and generated, and on a bare checkout the
  playground specs fail without it (verified by moving it aside locally). The
  e2e suite is nightly instead — `.github/workflows/nightly-e2e.yml`, 08:00 UTC
  plus `workflow_dispatch` — since it is minutes and memory-bound; it runs under
  `xvfb-run` with `ELECTRON_DISABLE_SANDBOX`, and 2 workers. Neither config sets
  an HTML reporter, so failures upload `test-results/` (traces, from
  `trace: on-first-retry`) rather than a report that is never written.
  `docs/TESTING.md` describes the new tiering. The nightly job's runner
  specifics are unverified until it first fires.

- [x] **Two different confirm modals.** Done 2026-09-05. The premise was half
  wrong: `showConfirmModal()` *is* the `#cm-confirm` singleton — they are one
  function in one file. The real duplication was next door. Six dialogs — the
  four import dialogs, the AxiCode build picker and `showPrompt` — each carried
  their own copy of the overlay scaffolding (create, append, Escape, backdrop
  click, remove the listener), and the copies had drifted: **Import Build Link
  was the only one you could not dismiss by clicking outside it**, and the
  picker was the only one that ignored Enter. That scaffolding is now
  `src/renderer/modules/form-modal.js`, and all six use it, so a dialog's
  confirm button is `[data-action="confirm"]` everywhere and Enter submits
  exactly when that button would (validity is the button's `disabled` state and
  nothing else — no more separate `linkValid` flags to fall out of step).
  `tests/unit/renderer/form-modal.test.js` pins the shared behaviour. `showPrompt`
  keeps its contract but its OK button is now accent rather than danger red —
  renaming a folder was never destructive.

- [x] **Team management was split across two dialogs and could not answer "who
  can do what, where".** Done 2026-09-06. The reported symptom was that role
  assignment and inviting felt janky "between the right click menu and the
  settings menu"; reading both surfaces showed why.
  - **The invite code, the member list and remove-member were implemented
    twice** — `settings-modal.js` `_renderTeamsList` / `_onTeamsListClick` and
    `share-modal.js` `_renderInviteSection` / `_loadMembers` — in different
    markup (`.sm-team__member` vs `.shm__member`) with different wording. Which
    one you got depended on how you arrived.
  - **Folder access was reachable one folder at a time**, by right-clicking that
    folder. Answering "why is this person read-only in Roaming" meant opening
    every folder above it in turn, and an owner could never see the whole
    picture at all.
  - *Fix:* one **Manage team** dialog, `src/renderer/modules/team-modal.js`,
    with People / Folder access / Team tabs. Both entry points lead to it:
    Settings → Teams is now the *list* of teams plus a Manage button, and
    right-click → Share… is genuinely folder-scoped — the invite code, what YOU
    may do here, Pull now, Stop sharing — with "Manage access ›" deep-linking
    into the grid on that folder's row.
  - The **folder × member grid** is the new surface. Rows are the team's folders
    nested by depth (the root keyed by the *team* id, since the root folder is
    not a synced item); cells are one level each, with inherited and defaulted
    ones dimmed and italic so the grants actually *set* somewhere are what the
    eye lands on. Setting a level re-reads the grants rather than patching the
    one cell — a grant changes what every folder below it inherits, and those
    cells are on screen too.
  - `folder-access.js` gained the tree it was missing. `levelFor` could only say
    "inherited from *somewhere*" because it had no chain to walk;
    `effectiveLevel` takes the chain and names the folder. `summarizeAccess`
    puts one person's whole-team access in a sentence ("Can edit, except Roaming
    (read only)") so the People tab answers the common question without making
    anyone read the grid.
  - **No new IPC and no server change** — this is entirely a re-arrangement of
    `teams:members`, `teams:grants` and `teams:set-grant`, which already return
    every grant in the team.
  - **Deliberately not built** (both need server work first): *assigning* roles
    — there is no set-role API, so owner/member is still fixed at creation or
    join — and per-invite links with their own role, expiry and revoke, which
    would replace the single rotating code. The dialog is shaped to take both.
  - Covered by `tests/unit/renderer/team-modal.test.js` (24) and a rewritten
    `folder-access.test.js` (22); the share-modal and settings-modal suites now
    pin the hand-off instead of the duplication. 194 suites / 2807 tests green.

- [x] **A folder's access should be set for everyone, not person by person** —
  2026-09-06. Follow-up to the entry above, from two observations: the per-person
  grid "can get cluttered with a lot of people", and there was no way to "blanket
  set" read/write for the whole team.
  - *Root cause:* a grant could only ever name a person. That is not a fact about
    the folder — it is a pile of facts about whoever happened to be in the team
    the day somebody clicked. A twenty-person squad had to say "read only" twenty
    times, and the twenty-first person to join silently got the role default
    instead. The grid was the honest rendering of a model that was wrong.
  - *Fix:* a grant may now name **everyone** — `user_id = '*'` in `folder_grants`
    (migration `0004_everyone_grants.sql`). One rule still resolves everything
    (`workers/sync/src/access.js`, mirrored in `src/main/folderAccess.js`): at one
    folder a person's own grant beats the blanket, and between folders the nearer
    one wins, blanket or not.
  - The **Folder access** tab is now one card per folder: the blanket level on the
    folder's own line, and beneath it only the people who differ. A folder nobody
    is excepted on is a single line, so the list is the length of the folder tree
    and does not grow with the team. Naming somebody is two steps — pick the
    person, then the level — because a grant stored at the blanket's own level
    would be an exception that excepts nothing.
  - The migration drops the `user_id` foreign key rather than inserting a phantom
    `users` row for `'*'`; a phantom person would have to be excluded from every
    query that counts or lists people, forever. `setGrant` already refuses a
    user_id that is not a member, so the key was never load-bearing.
  - A blanket change stamps `grants_seq` on **every** member, not one: it moves
    everyone's floor, and losing read access is invisible to the changes feed.
  - Found while testing: `TeamSync.setGrant`'s own `access` parameter shadowed the
    `folderAccess` module, so `access.EVERYONE` there was `undefined`. Hoisted.
  - **Needs a Worker deploy** (schema + resolution). 194 suites / 2836 tests green.

- [x] **The Folder access tab was still tough to manage** — 2026-09-06. Follow-up
  to the entry above. The card-per-folder list fixed the *width* problem (it no
  longer grew with the team) but not the *reading* problem: its length tracked
  the folder tree, so every folder was on screen whether or not it had anything
  to say, and answering "who can touch this folder?" still meant resolving
  inheritance in your head. Mocked three directions and workshopped them before
  writing any of it; the picked one was "pick a folder, see everyone on it".
  - *Fix:* the tab is a two-panel browser. Left is a filterable folder tree —
    a gold dot means the folder sets access of its own, a red one means somebody
    is shut out there — so the tree carries where the rules *are* without
    listing them. Right is one folder's whole picture: the blanket control, the
    people set on that folder, and a folded "Everyone else" line.
  - **Every row names where its level came from.** A person can be read-only here
    via this folder's blanket, a blanket several folders up, their own grant
    several folders up, or the team default, and those four are indistinguishable
    if you only print the level. `_sourceNote` says which.
  - A folder that **sets nothing** says so before you touch a control — dashed
    border, and the value reads `Inherited · Can edit` rather than `Can edit`.
    There is nothing to clear on such a folder, and the pane should not pretend
    otherwise.
  - "Everyone else" is **folded to a face stack and one sentence** by default.
    That list is the one thing in this design that grows with the team, and the
    blanket's whole point is covering people without naming them — so unfolding
    it is a choice, one click away.
  - The tree opens flat below 25 folders and at depth 1 above that, always
    auto-expands to the selection, and remembers nothing past close. The filter
    re-renders **only** `#tm-fa-tree`, because re-rendering the tab would rebuild
    the `<input>` being typed into and take the caret with it.
  - Share-dialog deep links now *select* the folder rather than highlighting a
    card in a list.
  - Found while writing the tests: the resolution rule is not what the mock said.
    Own-grant beats blanket only *at the same folder*; between folders the nearer
    grant wins regardless of which kind it is. The tests encode the real rule.
  - `.tm` widened 760→820px and the level controls to 190px, both after driving
    the running app over CDP showed the blanket card collapsing and
    `Team default · Can delete` clipping.

- [x] **The Discord release post announced the features and none of the fixes**
  — 2026-09-06. v0.18.0's notes ran to 6.4k characters; the workflow put the
  whole blob in one embed description and cut it at a hard 3800, so the post
  ended mid-sentence partway through the import section. Everything after that
  — comp tagging, the editor back button, and all six bug fixes — was never
  announced. The truncation was silent, and it always eats the *end* of the
  notes, which is exactly where Bug Fixes lives, so this got worse the more
  there was to say.
  - *Fix:* `.github/scripts/discord-release-post.py` splits the notes on their
    `###` headings, packs sections into embeds under Discord's 4096-per-
    description limit, and packs embeds into messages under the 6000-per-message
    one. The workflow posts each message in turn and warns on a non-2xx.
  - A section too large for one embed is broken on paragraph then line
    boundaries, so a split never lands mid-sentence.
  - Title, link and thumbnail ride the first embed only and the footer the last,
    so a multi-part post reads as one announcement rather than several.
  - Verified lossless against the v0.18.0 notes (every character survives the
    round trip) and unchanged for v0.14.0/v0.16.0/v0.17.0, which still go out as
    a single message.

- [x] **Right-click → Rename on a shared folder did nothing** — 2026-09-06.
  Reported as "we need some way of renaming a team". There has been one since the
  Manage team dialog shipped — Team tab → Rename, owners only — but the gesture
  people actually reach for dead-ended, so as far as anyone could tell there
  wasn't.
  - *Root cause, and the systemic half:* `folders:save` refuses a team root
    outright ("Rename or move the team from Settings → Teams.") because a local
    rename is reverted by the next `_ensureRootFolder`. `handleRenameFolder` had
    no `try`/`catch`, so that rejection escaped unhandled — and the inline input
    had already torn itself down by then, leaving the UI identical to a menu item
    that does nothing. It now toasts the reason. This was never specific to team
    roots: a read-only folder's refusal was equally invisible from this path.
  - *The feature half:* renaming a team root folder **is** renaming the team —
    `teamSync.renameTeam` rewrites the folder from the server's answer — so the
    menu item on a root now says **Rename Team…** and goes to the team rename.
    A non-owner gets it disabled with "Only the team owner can rename the team"
    rather than a control that fails on click.
  - Both entry points share `promptRenameTeam()` in `team-modal.js`. A second
    copy in the library would have been a second chance for the two to disagree
    about what renaming a team does to its folder.
  - The regression test was checked against the unfixed code first: it fails
    without the `catch`, which is the only thing that makes it worth keeping.

- [ ] **`tests/unit/teamsIpc.test.js` is flaky under a loaded full-suite run.**
  Four tests failed with "main process never finished startup" — `loadMain()`
  asserts `mockCtx.handlers.has("teams:outbox")` right after requiring
  `src/main/index.js`, so anything that makes startup slower or partial in a
  busy worker takes the whole suite down. Passes alone, and passed on an
  immediate re-run of the full suite, so it is timing, not order. Worth making
  the wait explicit rather than assuming startup finished synchronously.
  Seen while cutting v0.19.0.

- [ ] **`tests/e2e/specs/editor-profession.spec.js:119` ("loading skeletons
  appear during catalog fetches") was reported flaky by the nightly run** — it
  failed once and passed on retry. The six hard failures in that same run were
  stale specs and are fixed (cdb648c); this one is still open.

- [ ] **`folderStore.upsertFolder` has the same absent-vs-null `parentId`
  hazard that made team comps delete themselves.** Line ~153 does
  `typeof input.parentId === "string" ? input.parentId : null`, so a partial
  folder save would re-parent a team subfolder to the library root, and
  `folders:save` reads that as a move out of the team — enqueueing
  `enqueueFolderTree(..., "delete")`, which the server CASCADES to every
  descendant. Worse than the comp case if anything ever triggers it. Not fixed
  with the comp bug because no caller was found sending a partial folder record,
  and several DO pass `parentId: null` deliberately to mean "library root" (the
  team-root upsert in `teamSync._pullTeamInner`), so the two meanings have to be
  separated carefully rather than by the same one-line guard. `buildStore` and
  `compStore` now both carry the folder over; `folderStore` is the odd one out.

- [x] **Cache sync sessions in KV so `authenticate()` stops hitting D1 on every
  request.** Done 2026-09-06. Every authenticated sync call — including each
  client's 30-second poll — cost a `sessions JOIN users JOIN identities` round
  trip to D1 before any handler ran, and D1 row reads are the metered resource
  that took the whole service down on 2026-09-06. `authenticate()` now reads a
  `sess:<tokenHash>` entry from the SYNC_RL namespace first (no new binding, own
  prefix) with a 5-minute TTL, so roughly nine of every ten polls cost zero D1
  reads. The entry stores the session's own `expiresAt`, so one that lapses
  inside its cache window is refused and the dead row still reaped; logout
  deletes the entry outright rather than leaving a signed-out token authenticating
  for the rest of the TTL. Every KV helper fails OPEN — a KV outage falls back to
  D1 instead of signing everybody out. The TTL is deliberately far below
  `SESSION_BUMP_MS`, so a miss always lands inside the hourly window and the
  sliding expiry is unchanged. Known and accepted: display name / avatar / login
  are a snapshot and can trail a re-login by up to one TTL — no authorization
  decision reads them. Covered by 7 new cases in
  `tests/unit/worker-sync-auth.test.js`.

- [x] **Apply migration 0005 and stop the D1 row-read outage.** Done 2026-09-06.
  The service was down for every member from ~16:00 UTC — `authenticate()` threw
  `D1_ERROR: exceeded D1's free tier daily row read limit` before any handler
  ran, so the client showed "Internal error", an empty team list, and a
  permanent "Waiting to sync" clock. Worker logs showed 1,428 such failures and
  zero before 16:00, i.e. the midnight reset was healthy and burned through in
  about sixteen hours. Cause: the two missing indexes in
  `0005_read_amplifier_indexes.sql` — at 13 identities and 276 items that is
  ~290 rows of pure overhead per authenticated request, and 13 live sessions
  polling every 30s is ~37k requests/day, comfortably past the 5M row ceiling.
  `0005` was applied to remote D1 through the Cloudflare MCP (the wrangler token
  still lacks D1 permissions), with the `d1_migrations` ledger row (id 5)
  inserted by hand so a later `wrangler d1 migrations apply` does not re-run it.
  Verified: `identities_user` and `items_team_type` both present in
  `sqlite_master`. The account is now on Workers Paid, which lifts the free-tier
  ceiling — but the indexes and the session cache are what keep the steady-state
  read volume flat as the team grows.

- [x] **Build-history summaries still print raw trait ids.** ~~A trait swap
  reads `trait (tier 1): 1447 → 1449`.~~ Fixed: `diffTraitChoices` resolves both
  choices off the spec line's own `majorTraitsByTier` at DIFF time — the one
  moment both documents are in hand — and hangs `{name, icon}` on the op as
  `vis`. `renderSummary` prefers it, the compare table draws the icon, and the
  raw ids stay on `before`/`after` so `applyOps` is untouched. Entries written
  before this still print ids in the list, but the compare modal resolves them
  from the documents it already loads.

- [x] **Published payloads are 50–1000× bigger than the data they carry.**
  Measured 2026-10-07 on `gw2eww/axibuilds`: 58 builds average 1.3 MB (min
  866 KB), 9 comps average 17 MB (max 27.7 MB). A local build record is at most
  27 KB and notes top out around 7 KB, so notes are not the cause. Three
  multipliers: `serializeForPublish` re-inflates catalog data (full facts for
  every weapon skill, all major traits, profession mechanics); comps carry
  `boonCoverageHtml`, a pre-rendered snapshot that alone is 7.9 MB for one
  local comp (`comps.json` is 35.8 MB for 12 comps), plus every member build
  embedded; and `encryptBuild` encrypts raw JSON, then base64 adds another 33%.
  Ciphertext doesn't compress, so the CDN can't help. Compressing before
  encrypting should shrink these by ~5–10×: locally, gzip takes `builds.json`
  from 1.6 MB to 0.31 MB. Also worth computing boon coverage from
  structured data in the viewer instead of shipping HTML. This blocks any
  publish-on-save design. Any change needs a payload version flag so the SPA
  can still read existing links.
  Fixed by payload v2 (`docs/superpowers/specs/2026-10-07-publish-payload-shrink-design.md`): gzip + binary envelope, comps link members, coverage computed in the viewer. Measured on a real local build: v1 1,324,188 bytes -> v2 99,979 bytes (about 13x). Comp payloads (members linked, not embedded) are about 1 KB each, against 4.6-7.9 MB raw locally.

- [ ] **Share-code relic field is nearly full.** The relic index is a 7-bit
  field (max 127). After the Visions of Eternity Set 4 relics (#337) the table
  holds 118, so about 9 more relics fit. Before it overflows, widen the field
  with a codec version bump (see the stat-table v2 6-bit change for the pattern).
  Until then `BitWriter.write` throws on overflow, so copying a share code fails
  visibly instead of silently writing a wrong relic.

## axi-design conversion — follow-ups

- [ ] **Convert AxiVale and AxiBridge to axi-design.** They embed
  `packages/forge-render`, whose conversion in batch 5 changes the *form* of
  their embedded cards (square corners, ink outlines, hard blocks) while
  leaving their palette intact via `var(--axi-…, #literal)` fallbacks.
- [ ] **Users lost the per-theme backgrounds of the 8 full themes** (Molten
  Core, Frostforge, …). The design language has one ground; those themes are
  accents now. Raised deliberately in the conversion spec, not a regression.
- [ ] **`tests/unit/styles/asset-urls.test.js` should reject a bare
  leading-slash asset path** (`startsWith("/")`), which it currently permits.
  A parked Minor from an earlier task in this batch — worth closing before it
  becomes load-bearing behaviour someone codes against.
- [ ] **The app carries three byte-identical copies of its glyph SVG** —
  `src/renderer/styles/svg/axiforge-glyph.svg` (the renderer's, referenced by
  `src/renderer/index.html` and `src/renderer/styles/app.css`),
  `src/web/public/svg/axiforge-glyph.svg` (the web playground's, referenced by
  `src/web/chrome.js`) and `public/svg/axiforge-glyph.svg` (the site's —
  `src/site/vite.config.js:12` sets `publicDir` to the repo-root `public/`).
  They can drift independently. Generate the web and site copies from the
  renderer source at build time, or add a test that diffs all three for
  equality.
- [ ] **`.af-btn--danger` doesn't carry the resting offset block that
  `.axi-btn--primary` gets from the package.** It's a solid status fill, so on
  `:hover`/`:active` it lifts from flat instead of dropping from an
  already-offset rest state like the primary button does — a visual-parity
  question for whoever next touches the button set
  (`.af-btn--danger` in `src/renderer/styles/app.css`).
- [ ] **Task 24's orphaned-emitted-class scanner cannot see a class name
  assembled from an interpolated variable, and two spots in
  `comp-boon-coverage.js` fall in that gap.** `party-cov__src-target--foe`
  `--selfcondi`/`--mixed` are built through `${t.cls}`/`${targetClass}`
  (`comp-boon-coverage.js:413`, `:421`, `:437-439`, `:471`) and none of them
  has a CSS selector — `comps.css` styles only the base
  `.party-cov__src-target` class. Separately, `comp-boon-coverage.js:694` and
  `:765` query `.party-cov__src-target--self`, which nothing ever emits (the
  emitted name is `--selfcondi`), so both of those loops are permanent no-ops.
  Pre-existing, not introduced by this batch. The scanner cannot catch either
  case because `emittedClasses()` blanks `${...}` interpolations before
  looking for class names, by design (the same blanking is what keeps a
  ternary's own embedded quotes from truncating a `class="..."` attribute
  early) — a class name assembled at runtime is invisible to it either way.

### Parked gate holes (from the batch 1 final review)

These are scanner gaps in `tests/unit/styles/axi-design-rules.test.js`. Nothing
violates them today; each one is a way a violation could enter unnoticed in
batches 2–5. Ordered by how likely it is to matter.

- [ ] **The `font:` shorthand is unscanned.** `findFontFamilies` matches only
  `^font-family\s*:`, so `font: 700 12px Cinzel, serif` passes clean — and the
  converted files use the shorthand everywhere. Rule 8 / spec §7 require
  `font: var(--axi-t-*)`. This is the scanner most likely to be needed and
  least able to fire; worth closing at the top of batch 2.
- [ ] **Colour functions outside the enumerated set pass.** `hwb(…)` and
  `color(display-p3 …)` are not matched. `oklch`/`oklab`/`lab`/`lch` are
  covered, and `light-dark()` is caught only incidentally, via the hex inside
  it.
- [ ] **Vendor-prefixed radius passes.** `-webkit-border-radius: 8px` and
  `-moz-border-radius` slip `findRadiusLiterals`, whose regex is anchored
  `^border(?:-[a-z]+)*-radius`. `COLOUR_PROP` already handles the prefix case;
  copy that treatment.

### Parked observations (from the batch 1 final review)

- [ ] **In the web build, `styles.css` now loads *after* `web.css`.** The
  renderer sheet arrives via the dynamic `await import("../renderer/renderer.js")`
  in `src/web/main-web.js:24`, which Rollup code-splits, so its `<link>` is
  appended at runtime — last. Before this branch the relationship was inverted.
  Effect today is nil (all 22 unscoped `web.css` rules are `.web-topbar*`, a
  namespace the renderer sheet never touches; everything else is `.is-web`-scoped
  or `!important`), and `tests/unit/styles/import-order.test.js` cannot see it —
  it asserts the order of `import` statements in source text, not where a
  dynamically-imported module's CSS lands. Note it on the batch 5 brief.
- [ ] **`.subnav__back:hover` is the only hover that recolours its outline**
  (`src/renderer/styles/layout.css:222-227` adds `border-color: var(--axi-accent)`).
  All 14 other hover rules in the batch keep `--axi-ink-line` on the edge and
  answer in the block, the background step or the text colour, which is what
  rule 8's counterpart states. One-line fix, zero risk.
- [ ] **The Appearance picker now always persists a string, so every share URL
  carries `&t=`.** `settings-modal.js:383` writes the accent id unconditionally;
  the old `_applyTheme` wrote `themeId || null`, so a default-theme user stored
  `null` and published a URL with no `t=`. They now publish `&t=axi-gold`. Same
  rendered page, longer URL — benign, but pinned by no test, and there is now no
  way to store a falsy value (`src/main/index.js:1213, 1700, 1836, 1893` and
  `render-pages.js:608` are the readers).

### Batch 1 outstanding — carried out of the plan workspace

The workspace (`.superpowers/sdd/…`) is git-ignored and deleted when the batch
closes, so the items it was holding live here now.

- [ ] **Batch 2 must empty `PENDING_JS` in the same task that drops
  `library.css` from `PENDING`.** The gate's JS sweep seeds
  `modules/library/history-panel.js` and `modules/library/history-compare.js`
  as acknowledged-but-unenforced. Both carry live `linear-gradient` and hex
  literals. Convert the stylesheet without clearing the seed and the gate goes
  green over them permanently — the exact failure the sweep was added to catch.
  Today the obligation is carried only by a code comment.
- [ ] **The JS injection sweep is renderer-only.** `src/web`, `src/site` and
  `packages/` JS are unswept. Grepped clean today — no live gap — but it is the
  same blind-spot shape that hid the two library modules, and batch 5 owns
  those trees.
- [ ] **`src/renderer/styles.css` passes the gate trivially** (it is an
  `@import` manifest with no declarations). Its green is prospective coverage,
  not evidence of conversion.
- [ ] **The `<style>` template-literal extractor has no real-code coverage,**
  and a style element held on `this.styleEl` rather than a `const`/`let`/`var`
  binding would be missed. No such shape exists today.

**Manual gate, still owed at the running Electron app** (batch 1 changed the
chrome; none of this can be checked from a test):

1. Titlebar / left nav / subnav before-after.
2. *Decision:* the save-status warn/ok split — does "draft" now read as a
   warning rather than a neutral state?
3. *Decision:* `.af-btn--danger` has no resting offset block, so it lifts from
   flat on hover while `.axi-btn--primary` drops from an already-offset rest.
   Parity or deliberate difference?
4. *Decision:* `.axi-window` ships dead — nothing in `src/` carries the class.
   Wire it to `<body>` or delete the rule (`app.css:43-45`).
5. The accent-collision case in the picker.
6. Profession auto-theming end to end.
7. Click through: workspace menu, save, subnav overflow, one destructive
   confirm — a missed class rename shows as an unstyled button, a missed `id`
   as a dead one.
8. The update pill's opacity blink.
9. The glyph at all three sizes.
10. *Decision:* do the accent labels wrap? `settings-modal.css:476-480` sizes
    the track `minmax(96px, 1fr)`, chosen for the old stacked card; the new
    `.af-accent-card` is a horizontal row, leaving ~50px of text box for
    "Violet Purple", "Electric Blue", "Emerald Mint", "Slate Silver".
11. *Decision:* `.subnav__item--active` fills while `.leftnav__item--active`
    outlines, and both mean "this is the current page" — which under rule 5
    (filled = status, outlined = annotation) say different things. Every later
    batch copies whichever answer stands.
12. *Decision:* the publish ticker's window used a `mask-image` gradient to fade
    its top and bottom edges. Rule 1 forbids gradients unconditionally, and the
    gate's scanner reads an alpha mask the same as a painted one, so it is gone
    and the window hard-clips (`cards.css:344-346` carries the note). A hard clip
    is arguably more in-language than a fade was — confirm at the running app
    that the clipped rows read as intentional and not as a cut-off bug.
13. *Decision:* `.publish-ticker__spinner` was a circle by `border-radius: 50%`,
    which rule 3 forbids along with every other rounding. The first conversion
    made it a rotating square; task review pointed out `app.css:80-96` already
    ships a work indicator (`.af-dot` + `.af-work`, a compositor-only opacity
    pulse, already reduced-motion gated), so the bespoke shape is gone and both
    ticker sites now emit `af-dot af-dot--idle af-work`. Check that a pulsing
    9px square reads as "working" in the publish ticker as clearly as a spinner
    did — it is the same primitive the rest of the app uses, but this is the
    first place it stands in for a spinner rather than a status light.
14. *Decision (batch 2 final review, I4/M11):* the small metadata diamond is
    now one shared class, `.af-sep-diamond` (`app.css`), and it is **filled**
    from the neutral ramp rather than outlined. It had to be: `.axi-diamond`
    shrunk to 5px is, under the global `border-box` reset, entirely border — an
    invisible `--axi-ink-line` speck on `--axi-surface` with the fill never
    painting, which is what the breadcrumb was drawing. Confirm it reads as a
    separator at both sites: between library breadcrumb crumbs, and on the
    comp-list row's bottom line between the profession icons, the party summary
    and the boon meter.
15. *Decision (batch 2 final review, I9):* the bulk bar's **Delete** button was
    `--axi-danger` text on the bar's `--axi-accent` fill, about 1.9:1 — the one
    label a user must read. It is now inverted: a danger fill with near-black
    text, which is the file's existing destructive idiom
    (`.comp-line__btn--remove:hover`, `.comp-line-trash--over`) and rule 5's
    "filled asserts a value". Confirm it still reads as destructive rather than
    as the *primary* action on the bar, since it is now the only one of the four
    buttons carrying a fill.
16. *Check (batch 2 final review, I5):* four `prefers-reduced-motion` blocks
    were added — `library.css` (`.lib-nav-item`, `.lib-tv__sort-btn`,
    `.af-tile`, `.lib-banner__btn`), `build-sources.css`
    (`.comp-pool-sources`), `history-compare.js` (`.hist-compare__restore`) and
    `history-panel.js` (`.history-panel__revert`). Nothing in the test suite can
    observe paint. With the OS "reduce motion" setting on, confirm each of those
    seven controls no longer moves on hover — and that its resting appearance is
    unchanged, since only `transform` is cancelled.
17. *Check (pulled forward from batch 5):* the skill/trait hover card
    (`.hover-preview`, `packages/forge-render/src/forge-render.css`) was
    converted out of order, because it is the app's most-looked-at surface and
    was still wearing the bridge's rounded corners, blurred drop shadow, panel
    gradient and inset accent glow. The rest of that file is still legacy, and
    the card's fact rows are styled from `detail-panel.css`, which batch 4
    owns — so confirm the converted frame and the unconverted rows inside it
    do not read as two different cards until those land.
18. *Check (batch 2 final review, I6 — Ruling 79):* the typography constraint
    moved rendered type, and it is the one constraint in the whole conversion
    with no mechanical backstop, so this is the round's widest visual change
    and the only one nothing can see but a person. Two caps headers went from
    9.5px/600/`.12em` to `--axi-t-micro` with `--axi-ls-micro` (`.04em`) — a
    larger glyph at a third of the tracking — and three 12px bodies became
    13.5px. Confirm the caps headers still read as headers rather than as body
    text, that the looser-to-tighter tracking change did not close them up, and
    that the 12→13.5px rows did not reflow or clip anything they sit beside.
19. *Check (batch 2 final review, I10):* `comp-detail.js:1797`'s colour-swatch
    border doubled from a literal `1px` to `--axi-border-hairline` (2px) in the
    mini-card colour menu. Correct against rule 3 — a literal 1px would be a
    fourth edge weight beside the three the language defines — but it is a
    visible change to a small dot in a menu, and at 2px the border is a larger
    share of the swatch than it was. Confirm the "Default" swatch still reads as
    an empty outlined dot rather than as a filled one.

### Parked from the batch 2 conversion

- **`renderBuildList()` is dead code.** `src/renderer/modules/render-pages.js:175`
  returns immediately on `if (document.getElementById("lib-content")) return;`,
  and `#lib-content` is unconditionally present at `src/renderer/index.html:416`.
  Lines 179-323 have therefore never run since the library module landed. The
  `.build-card*` classes they emit have no CSS anywhere in the repo — confirmed
  with `grep -rn '\.build-card' src/ packages/ --include=*.css`, zero hits — so
  the dead branch also renders unstyled. `renderer.js:288` queries `#buildList`,
  which is not in `index.html` either, so `_el.buildList` is null. Deleting it is
  a refactor and was out of batch 2's scope (Global Constraint 10). ~145 lines.
- **`custom-select.css` should adopt `.axi-picker`.** Batch 1 converted it
  against axi-design 1.8.0, where the native `<select>` popup is OS chrome the
  language cannot reach — no ink outline, no offset block, its own selection
  colour. 1.10.0 added `.axi-picker` for exactly this case, and Electron is the
  case. Batch 2 adopted it in the library and comps dropdowns only (Ruling B);
  batch 4 owns the modals where the rest of the selects live.
- **The comp slot's hover card may not be portaled.** Rule 4 requires tooltips
  at `<body>`; `comps.css:1962-2000` styles one positioned relative to its slot.
  Moving it is a behaviour change, so batch 2 converted its colours only.
- **Decisions taken in batch 2 that want a human eye at the running app:**
  `.status-card--done` caps in `--axi-ok` rather than the accent (done is a
  status the language has an ink for); `.comp-badge--draft` outlines while
  `--published` and `--shared` fill (draft is the absence of publication, and
  filling it would make "not yet done" the loudest thing in the row);
  `.src-chip--foreign` outlines in the accent rather than filling, and its file
  header claims the variant exists to "catch the eye in a list of twenty rows"
  — check that it still does.
- **`skeleton.js`'s icon buttons grew from roughly 30×28 to roughly 40×42**
  across the library toolbar conversion (Ruling 38). Confirmed again here: the
  growth is unchanged by this task and still reads correctly against the
  converted `.af-tile` grid it sits above.
- **`__prof-overflow`'s count sits at full row ink when its row is selected.**
  Carried from an earlier task with no counter-evidence found in this one;
  unresolved, left for a running-app check alongside the other decisions above.

- **The shared `@keyframes af-pulse` actually pulses at both depths.**
  `src/renderer/styles/app.css` defines one pulse whose dim stop reads
  `var(--af-pulse-dim, .25)`; `.af-work` takes the fallback and `.skel`
  (`skeleton.css`) overrides it to `.55`. A custom property inside a keyframe
  step is resolved per-element by Chromium, but no test can observe paint, so
  confirm at the running app that the work dot still dips deep and the loading
  placeholders dip shallow. If the `var()` failed to resolve, both would dip to
  `.25` — a working pulse at the wrong depth, not an obvious breakage, which is
  why it needs an eye rather than a scanner.

### Deferred from the batch 2 final review

The whole-plan review of batch 2 returned 1 Critical, 11 Important and 14 Minor.
Everything actionable in a single fix round was fixed there; these are the items
that were deliberately deferred, each with enough reasoning that a future reader
does not have to re-derive it. Manual-look items from the same review are folded
into the numbered manual gate above (14–16).

- [ ] **I7 — adopt `.axi-table` on `.bsm-table`.** `build-sources.css`'s table
  block re-spells the package's `.axi-table` (`axi.css:1008-1034`) declaration
  for declaration: `width: 100%`, `border-collapse: collapse`, a `th` ruled at
  `--axi-border-control` and a `td` at `--axi-border-hairline`, both in
  `--axi-rule`. `build-sources-modal.js` emits `<table class="bsm-table">` with
  no `.axi-table`, and `grep -rn 'axi-table' src/renderer --include=*.js`
  returns nothing: the primitive is adopted **nowhere** in the app. This is the
  batch's headline defect class — a shape reinvented when the package already
  ships it. Deferred to whichever of batches 3 and 4 owns the remaining tables,
  so the adoption happens once across all of them rather than as a one-off here,
  and **it should be the first thing that batch does.** (The fix round did
  convert this table's `th`/`td` typography to the same tokens `.axi-table` uses,
  so the hand-rolled copy at least stops drifting further in the meantime.)
- [ ] **M5 — spec §3.1's `.axi-ticks` obligation is discharged as "attempted and
  correctly reverted", not silently dropped.** The tick run was added and then
  removed again in `b97cf592`, on the ground that `headerBoons` was already a run
  of equal-size marks and the new one could not follow the self-boon toggle.
  That is the right call and it is recorded here as the disposition rather than
  left implicit in a passing test. Consequence: the axi-design **1.10.0 version
  floor** (Ruling A) now rests on `.axi-picker` alone, and the gate's
  package-floor list was narrowed to the nine primitives the app really adopts
  (`tests/unit/styles/axi-design-rules.test.js`).
- [ ] **M7 — the domain palette has two homes.** `src/shared/professions.js`
  holds the nine profession hues plus `SLOT_ROLES` (2 hexes) and `TARGET_ROLES`
  (5 bespoke hexes: ally / self / foe / selfcondi / mixed), and
  `src/renderer/modules/constants.js:430-455` holds nine more in
  `COMBO_FIELD_COLORS` / `COMBO_FINISHER_COLORS` — all of them reaching CSS
  through `--axi-series`. Rule 10's answer past two series is the accent against
  the neutral ramp, and ally-vs-self is a two-value distinction, so
  `TARGET_ROLES` in particular is five inks where two would do. Consolidating is
  a cross-file palette decision, deferred to batch 3. Also note that
  `professions.js` hosts `SLOT_ROLES` despite its name.
- [ ] **M8 — the copied switch knob-travel `calc()`.** `comps.css`'s
  `.party-cov__toggle[aria-checked="true"] .axi-switch__knob` re-derives the
  package's formula verbatim: `calc(var(--axi-switch-w, 46px) - 2 *
  var(--axi-border-control) - var(--axi-switch-knob, 16px) - 4px)`. It has to,
  because `role="switch"`/`aria-checked` correctly live on the focusable
  `<button>` rather than the decorative span, so the package's
  `.axi-switch[aria-checked="true"] .axi-switch__knob` descendant selector
  cannot match. The package's own comment says the formula exists so the slug
  stays right at any border weight — which means the copy will silently drift
  the first time upstream retunes it. Wants `:has()` or an upstream
  `.axi-switch` variant that reads its state from an ancestor. Upstream
  decision, not AxiForge's alone.
- [ ] **M10 / M12 — decide "one chip family, one work indicator" once.** Four
  hand-rolled hairline-outlined chips sit beside the adopted control-weight
  `.axi-chip`: `.src-chip` (`build-sources.css`), `.pill` (`cards.css`),
  `.history-panel__badge` and `.hist-strip__pair` (`history-panel.js`). A reader
  sees two chip families in one app. Separately, `library.css`'s
  `.lib-toast--loading::before` keeps a bespoke rotating-square loading mark
  built from a `border-top-color: transparent` trick, beside the shared
  `.af-dot af-work` that `a4c26858` adopted elsewhere precisely because
  "app.css already ships a work indicator". Deferred to batch 3, which owns the
  next tranche of chip- and indicator-bearing screens: deciding once is cheaper
  than three more rounds of the same finding.
- [ ] **I10 — `src/renderer/modules/library/library.js`'s inline literals.**
  Around `:1974` it writes `border: 1px solid var(--input-border)` plus
  `border-radius: 4px` into a `style=""` attribute, and around `:2014-2150` it
  writes `#556`/`#c55`/`#5a5`/`#889` status inks the same way. That is a literal
  border weight, a radius, a legacy bridge token and four colour literals. Not a
  batch-2 conversion target — but `PENDING_JS` is now empty and the gate's JS
  path only extracts injected `<style>` blocks, so a `style=""` attribute is
  invisible to it and the gate reads as though the renderer's JS is clean. Parked
  **explicitly** rather than by omission; belongs to whichever batch owns this
  file.
- [ ] **I11 — the drag-ghost fade wants a rule upstream.** Four clone opacities
  (`.lib-drag-active` 0.5, `.lib-drag-fallback` 0.9, `.comp-cat-drag-ghost` 0.9,
  `.comp-drag-icon-ghost` 0.9) now stand as an explicitly **app-level deviation
  from rule 2, owned locally** — the reasoning is written out once in
  `library.css`'s drag block and echoed in the gate's `OPACITY_ALLOWLIST`.
  Earlier rounds attributed them to a rule-2 exception that
  `../axi-design/docs/RULES.md` does not contain, and RULES.md's preamble is
  explicit that a thing which cannot be justified by a rule "either needs a new
  rule written for it, or does not belong in the system". The durable answer is
  therefore either a rule written upstream for "a representation of a thing
  being moved", or clones distinguished without opacity. Upstream decision, not
  AxiForge's to make alone — and until it is made, a fifth clone fade needs that
  decision rather than a citation of the local one.
- [ ] **M14 — typeahead on the sort picker.** The native `<select>` `.axi-picker`
  replaced let you type a letter to jump to an option; neither `.axi-picker` nor
  the filter dropdowns do. The fix round restored ArrowDown/ArrowUp on the closed
  trigger (Enter/Space already worked), which is the part of the listbox pattern
  the control was clearly missing. Typeahead is parked as a language-level
  question — it belongs in the package's `.axi-picker`, not in one app's
  control — rather than as this one control's regression.
- [ ] **Gate holes, for the batch-3 gate task.** The batch-2 list already in this
  file grows by these, all of them things the fix round had to find by reading:
  nothing checks that a hover's `translate` is paired with a *grown* shadow
  depth (I3 was the second instance of that mismatch); nothing reads inline
  `style=""` attributes or SVG presentation attributes, so `opacity="0.3"` and
  `rx="1"` on an inline `<svg>` are free (I10, M9); no scanner covers bare
  `font-size`/`font-weight` in a file that has been converted — I6 is the widest
  surface in the whole conversion with no mechanical backstop, and the
  already-parked hole above is about `font-family`, a different check; and
  `prefers-reduced-motion` coverage of app-local lifts is entirely unchecked
  (I5), which is why six of them survived a whole batch.
- [ ] **Reduced-motion gaps in batch-1 files.** `app.css`'s `.af-accent-card`
  hover and three lifts in `layout.css` are the same class as I5 but sit outside
  batch 2's range. Fold into batch 3 with the rest of the batch-1 carry-over.
- [ ] **Two latent traps, recorded rather than lost.** (a)
  `.axi-picker__pop--fixed` popovers stay inside `.axi-picker` rather than being
  portaled to `<body>` as the package's `--fixed` contract describes. Harmless
  today because no ancestor of a picker carries a `transform` — and a
  re-anchoring bug the day one does, since a transformed ancestor becomes the
  containing block for a `position: fixed` descendant (RULES.md rule 4's
  structural note). (b) `comp-tags.js` sets `popover.style.zIndex = "9999"`,
  which is outside the app's `--z-*` scale and above `.axi-picker__pop`'s
  layer 41 — a component shouting over the stack instead of joining it. Both
  pre-existing; the batch-2 diff only removed a `position: fixed` beside the
  second one.
- [ ] **`.comp-detail__divider` and `.comp-hover__sep` draw an invisible
  separator** — `--axi-ink-line` on an `--axi-surface` ground. The legacy
  `--line` they were converted from was equally invisible, so the reskin is
  faithful and this is a bug the conversion *inherited* rather than introduced.
  Worth one look at the running app to decide whether either separator is
  wanted at all; if it is, `--axi-rule` is the weight-and-colour pair for a line
  drawn inside content.
- [ ] **A `<button>` does not inherit `font`, and nothing in this app resets
  it.** Neither the package's `axi.css` nor `app.css` carries a
  `button { font: inherit }`, so every button whose classes never name a font
  draws its label in the *browser's default face* — outside the type scale
  entirely, and invisible to every gate we have, since the markup and the CSS
  are each individually fine. Found via the titlebar workspace button, whose
  `.titlebar__user` span had `font: var(--axi-t-small)` patching the symptom
  while the button around it stayed on the UA face; fixed there by naming the
  font on the button (`buttons.css`). A sweep of the renderer found 27 more
  buttons in the same state. Most are icon-only — a close `×`, a pin, a
  collapse chevron — where nothing renders in the wrong face and the bug is
  latent. Four render real text and are live defects today:
  `history-panel__revert` (`history-panel.js:429`, `:581`) and
  `hist-compare__restore` / `__confirm-no` / `__confirm-yes`
  (`history-compare.js:693`, `:705-706`). Two candidate fixes: name the font on
  those rules, or add one global `button { font: inherit }` to `app.css` and
  let the exceptions override. The global reset is the real upstream fix but
  restyles every latent case at once, so it wants a person at the running app
  rather than a green suite. Either way the durable guard is a gate scanning
  for a button whose class list reaches no `font` declaration — write it with
  the existing 27 fixed, or it lands red.

- [ ] **`bridge.css` outlived its schedule.** The conversion spec (§8) deletes
  it in batch 5. Batch 5 has landed and it is still here, because the schedule
  assumed batches 3 and 4 would run first: what is left in the gate's `PENDING`
  is the editor (`specializations`, `skills`, `equipment`, `notes`,
  `detail-panel`) and the ten modal sheets, and every one of them still reads a
  legacy name the bridge defines. The deletion belongs to whichever batch
  empties `PENDING`. Its companion `forge-render-bridge.css` IS gone: batch 5
  converted `forge-render.css`, so the `--fr-*` names are defined inside the
  package now, each re-pointed at an axi token with its pre-conversion value as
  the fallback.

- [ ] **Batch 5's two release-gated steps are unrun.** The spec ends batch 5
  with the Playwright `spa`/`playground`/`e2e` suites and a marketing
  screenshot regeneration. Both are release-only work here (jest is the dev
  loop), so they are queued for the next release pass rather than run
  mid-session. One spec selector was updated blind along the way and wants that
  pass to confirm it: `tests/spa/specs/smoke.spec.js` and
  `tests/e2e/specs/comp-slot-holes.spec.js`, both of which assert on comp
  detail markup this batch and the previous one rewrote.

- [x] **`renderCompCard` threw on a party line with a hole in it.** `slots` is
  meant to be dense, but a record from an import, a sync payload or a
  hand-edited `comps.json` can carry a `null`, and the pool's
  `renderMissingMiniBuildCard(null)` read `null.length` and took the whole card
  down. The party lines beside it already tolerated the same shape, and the
  desktop has an e2e spec for exactly this
  (`tests/e2e/specs/comp-slot-holes.spec.js`) — only the package's chat-embed
  card did not. *Fix:* `.filter(Boolean)` before the pool map,
  `packages/forge-render/src/comp-card.js`. Found by rendering the card for
  batch 5's review, not by a test; the package has no coverage for a holed
  line, which is worth adding.

- [ ] **Three profession/role colour tables, not one.** Batch 2 consolidated
  the nine profession hues and batch 5 moved them into
  `packages/forge-render/src/professions.js` (the package publishes standalone
  and cannot import out of the repo, so `src/shared/professions.js` re-exports
  from it). That file now also owns `SLOT_ROLES` and `BUILD_ROLES`;
  `src/shared/professions.js` still owns `TARGET_ROLES`, and
  `src/renderer/modules/constants.js:430-455` still owns
  `COMBO_FIELD_COLORS` / `COMBO_FINISHER_COLORS`. All five reach CSS the same
  way, through `--axi-series`, so this is about where the tables live rather
  than how they are applied.

- [x] **`buildChatLink.js` ignores `GW2_API_ROOT`.** Every other GW2 API caller
  honours it (`src/main/gw2Data.js`), and the e2e harness points it at the mock
  server — but `buildChatLink.js` hardcodes `https://api.guildwars2.com` in
  `fetchNameIcons`, `resolveWeaponSkills` and gw2buildlink's own
  `DefaultGw2ApiClient`. So chat-link generation is the one path that reaches
  the live API during tests, which is why
  [#324](https://github.com/darkharasho/axiforge/pull/324) had to be proved with
  a scratch script and a production console log rather than a spec. Routing it
  through the same root would make the whole feature testable offline.
  *Fix:* every GW2 request on the chat-link path already passes through
  `rateLimitedFetch`, so that is where `GW2_API_ROOT` is applied — it rewrites the
  hardcoded `https://api.guildwars2.com/v2` prefix, which catches gw2buildlink's
  requests (it offers no base-URL option) as well as our own. Baked mode still
  wins first on the web. Covered by a test that runs the real module in a Node
  child (Jest cannot load gw2buildlink's ESM) and checks every URL it requests.
  *Follow-up, done:* that left the e2e mock server answering gw2buildlink, which it
  could not — `ids=all` lists 404'd, so the nightly "Chat Link" spec in
  `library.spec.js` broke the moment #328 merged. The mock now routes `ids=all` and
  the single-resource paths (`/professions/<id>`, `/specializations/<id>`,
  `/pets/<id>`); `?search=` already worked, since the live API ignores it and lists
  every skill id too. `tests/e2e/fixtures/professions.json` gained `code` and
  `skills_by_palette`, and `capture.js` now merges those two fields in from the
  `v=latest` schema so a recapture keeps them. The spec round-trips a full
  Necromancer build instead of an empty one, and
  `tests/unit/e2eMockChatLink.test.js` round-trips full Necromancer and Ranger
  (pets) builds through the mock's routes in the Jest loop, so this cannot quietly
  rot again between nightlies.

- [x] **One unresolvable id kills the whole chat code.** gw2buildlink fetches
  every skill/trait id and rejects the entire encode if any single lookup 404s —
  a build carrying one stale id (a skill removed from the API, a hand-edited
  JSON) produces no link at all instead of a link missing that one slot. Seen
  while probing #324: an invented utility id took down a build that was
  otherwise complete. *Fix:* a partial link beats no link, so `generateChatLink`
  now resolves every id against the same (cached) client the encode uses and
  drops only the ones that will not resolve — `sanitizeTemplateInput` in
  `src/main/buildChatLink.js`. A dead trait costs its own tier, a dead
  specialization empties its line, a dead skill empties its slot, and the rest of
  the build still encodes; what was dropped is named in a `console.warn`. A
  missing profession is still fatal, since there is no template without one.
  Transient failures (a dead network, an exhausted 429, a 5xx) are rethrown
  rather than dropped — truncating a build on a network blip and calling it
  success would be worse than failing. Covered by 11 cases in
  `tests/unit/buildChatLink.test.js`.

  *Follow-up, done:* the drop list now reaches the user. `generateChatLinkReport`
  returns `{ link, dropped }` (cached alongside the link, so a second copy of a
  saved build still warns), exposed as `builds:generate-chat-link-report` /
  `desktopApi.generateChatLinkReport` on desktop and web. Every copy surface — the
  editor button, the editor share menu, the library context menu and the web top
  bar — still copies the code and then raises a warning toast naming each missing
  slot ("…without 1 entry the GW2 API doesn't recognize: utility 1 skill 999999").
  `generateChatLink` keeps returning a bare string for the Discord/publish/local-API
  callers. Covered by `tests/unit/chatLinkNotice.test.js`, three cases in
  `tests/unit/buildChatLink.test.js`, and a Chat Link case in
  `tests/e2e/specs/library.spec.js` that seeds a build with a dead utility id.
