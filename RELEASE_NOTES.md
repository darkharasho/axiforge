## Version v1.7.12 — January 2, 2027

### Bug Fixes

- **+3% to All Attributes.** Food and utility items with this bonus now raise your stats in the Attributes panel. Before, the bonus was listed but never added. This covers Snow Diamond Ornament, Decade Enhancement Station, Super Sharpening Polygon, Tray of Decade Desserts, Bag of Popped Candy Corn, New Year Rice Cake and Elder Draco-Pop. Hover a stat to see how much it adds.

## Version v1.7.11 — January 1, 2027

### Bug Fixes

- **Trait boons missing from skill tooltips.** Skills with separate WvW/PvP values didn't show the boons a trait adds. Call of Valor now shows Resistance with **Roaring Reveille**, and Banner of Tactics, Banner of Discipline and Battle Standard show Resolution with **Doubled Standards**. Boon coverage counts these too.
- **Windborne Notes.** Ranger warhorn skills (Hunter's Call, Call of the Wild) now show the Regeneration the trait grants: 6s in PvE, 4s in WvW and PvP.

## Version v1.7.10 — December 31, 2026

### Bug Fixes

- **Vindicator F4 skill.** The build editor always showed Archemorus's Strike as F4, whichever grandmaster trait you picked. F4 now follows the trait: **Friend of the Luxons** gives Archemorus's Strike, **Friend of the Kurzicks** gives Shield of Saint Viktor, and Heated Rivalry has no F4.

## Version v1.7.9 — December 15, 2026

### New Features

- **Guild comps in game.** Link a team to your Guild Wars 2 guilds and mark its comps active, and the **AxiForge Guild Comps** plugin for AxiDPS shows them to your guild members in game. Add a GW2 API key in Settings first (it only needs the **account** permission), then pick your guilds from the list on the team. Only comps whose builds your members can see are shown.
- **Copy outside builds into a comp.** When a comp uses builds from outside the team, you can copy them into the team so everyone can see them. Builds that were deleted are named so you know what's missing.

## Version v1.7.8 — December 8, 2026

### Bug Fixes

- **Revenant skills on imported builds.** Revenant builds imported from a chat code showed the Conduit legend's skills (Shielding Hands, Twin Moon Sweep and the rest) on their cards, whichever legends the build actually used. Chat codes now import the skills of the build's first legend, on land and underwater. Revenant builds imported before this fix still have the wrong skills saved. To correct one, open it in the editor and save it.

## Version v1.7.7 — December 6, 2026

### Bug Fixes

- **Crowd control in party compositions.** The Crowd Control row in a comp's party coverage was missing most skill CC, because the stuns, dazes, knockdowns, knockbacks, launches, pulls, floats and sinks that skills list on the wiki were dropped. Only trait CC and fears/taunts showed up. Skills like Well of Silence, Shadowfall, Gravity Well, Tides of Time, Wrathful Grasp, Temporal Rift, Earthquake, Updraft and spear CC now count again. Jade Winds' stun and Forced Engagement's taunt still don't show, because the wiki doesn't list them as standard CC.

## Version v1.7.6 — December 5, 2026

### New Features

- **Conditional crit buffs.** The Boons section of the Equipment panel has a new **Conditional Buffs** row under Trait Stacks. **Hunter's Tactics** (Ranger, Skirmishing) no longer adds +10% critical chance all the time, which made crit read 10% higher than in-game. Switch it on there to count it when you're flanking or hitting a defiant foe. **Relic of Mistburn** gets its own toggle while equipped and adds its crit when you're at or above the might threshold: +10% in PvE, +5% in WvW.

## Version v1.7.5 — December 2, 2026

### New Features

- **Back up your settings.** Settings → Data & Cache has a new Backup section. **Export Settings** saves your settings (appearance, Discord webhooks and threads, library view and more) to a file, and **Import Settings** restores them, for example after moving to a new PC. Sign-ins and window position aren't included, and your builds still use Export All. The file contains your Discord webhook URLs, so keep it private.

## Version v1.7.4 — December 2, 2026

### New Features

- **Crowd control in party coverage.** Party coverage now shows crowd control (CC) alongside boons and conditions, so you can see which builds in a comp bring stuns, knockdowns and other CC.
- **Sharper boon and condition icons.** Boon and condition icons now use crisp built-in artwork instead of images loaded from the Guild Wars 2 servers, so they look the same everywhere, including skill tooltips.

## Version v1.7.3 — November 30, 2026

### Bug Fixes

- **Warrior bursts need their weapon.** Party coverage counted every burst whatever you had equipped, so a mace/warhorn Warrior listed Arcing Slice (greatsword) as a fury source. A burst now counts only when its weapon is in one of your weapon sets.
- **Bursts are listed once.** Arcing Slice appeared three times under fury, once for each adrenaline level. It now shows once, at its full-adrenaline duration.
- **Elite spec skills replace the core ones.** A Spellbreaker's bursts were counted alongside the core bursts they replace, and the same applied to Weaver's attunements. Only the elite spec's version is counted now.

## Version v1.7.2 — November 30, 2026

### Bug Fixes

- **Party coverage now counts both Revenant legends.** Skills from your second legend, such as the Dwarf's Inspiring Reinforcement (stability), were missing unless that legend was active.
- **Roaring Reveille's boons now count for allies.** The resistance it adds to Call of Valor showed as self-only, so party lines had no resistance source.
- **Vindicator dodges need their trait.** Imperial Impact, Death Drop and Saint's Shield appeared in party coverage whenever Vindicator was equipped. Now only the dodge from your chosen grandmaster trait is counted.

## Version v1.7.1 — November 30, 2026

### Bug Fixes

- **Specter's Grasping Shadows no longer shows alacrity in WvW or PvP.** With Shadestep, Grasping Shadows grants alacrity only in PvE; in WvW and PvP it grants regeneration. Party lines, boon coverage and the skill tooltip now follow your build's game mode, and the same applies to any other trait whose effects differ by game mode.

## Version v1.7.0 — November 28, 2026

### New Features

- **Trait stacks on Assumed Boons.** Some traits give stats that build up in combat. You can now set their stacks yourself under Trait Stacks to see the stats at any stack count.
  - **Attacker's Insight** (Spellbreaker): 0–5 stacks, +50 Power, Precision and Ferocity per stack (+30 in WvW).
  - **Death's Carapace** (Deadly Strength): 0–30 stacks, +10 Power and Condition Damage per stack.

  Before, both bonuses were always added at their maximum.
- **All / Clear boon presets.** The Assumed Boons header has two new buttons. **All** turns on every boon at full uptime (25 Might, 25 Stability), and **Clear** turns them all off.

## Version v1.6.5 — November 23, 2026

### New Features

- **Comp Discord posts update for the whole team.** When a comp in a team folder is shared to Discord, the post is now remembered on the comp itself and synced to your team. Any teammate who has the same webhook set up in their settings keeps that post up to date when they edit the comp or one of its builds, no matter who shared it first. Webhook tokens are never synced. If a post's message is deleted in Discord, it's removed from the list for everyone.

## Version v1.6.4 — November 23, 2026

### New Features

- **Unsaved-changes prompt when leaving a build.** If you leave the editor with unsaved edits (from the left nav, the editor's back button or a linked comp), AxiForge now asks whether to Save, Discard or Keep editing. Loading another build, starting a new one or importing over unsaved edits uses the same prompt instead of the plain system dialog.

### Bug Fixes

- **Large comps post to Discord again.** Comps with many full parties failed to share or sync to Discord with `Discord returned status 400: {"embeds": ["0"]}` because the party grid was too long for one Discord field. The grid is now split across several fields.
- **Party Coverage counts both weapon sets.** Combo fields, finishers and boons from a build's second weapon set (and underwater sets) now count toward a comp's Party Coverage. Elementalist and Engineer stay single-set since they can't weapon swap.

## Version v1.6.3 — November 15, 2026

### Bug Fixes

- **Visions of Eternity Set 4 relics are now available.** The Relic of the Lantern, Relic of the Last Tyrant, Relic of the Eternal Alchemy, Relic of the Tyrian Hero, Relic of the Curator and Relic of the Visionary now appear in the relic picker and are kept when you share a build. The Relic of the Curator has no stat lines yet because the GW2 wiki doesn't list any. Future relics should also show up sooner.

## Version v1.6.2 — November 8, 2026

### Bug Fixes

- **Ranger pet picker shows the right pets on land and underwater.** The Juvenile Siege Turtle was hidden from land pet slots, and pets that can fight both on land and underwater only appeared in one of the two. Drakes now show up on land, and Bears, Devourers, the River Otter, Jaguar, Snow Leopard, Jungle Stalker, Tiger and White Tiger now show up underwater. Shark, Armor Fish and the Jellyfish stay underwater-only.

## Version v1.6.1 — November 8, 2026

### Bug Fixes

- **Trait stat bonuses no longer disappear when Fury is off.** Traits that grant Fury as a side effect, such as Warrior's Roaring Reveille (Tactics) and Necromancer's Furious Demise, were treated as if their stats only applied while you had Fury. Their bonuses now always appear in the attributes panel. Roaring Reveille gives +120 Concentration in PvE and +60 in WvW and PvP. Traits whose stats really do depend on Fury, such as Raging Storm, still follow the Fury toggle.

### Other Changes

- **Signed Windows installer.** The Windows installer is now code-signed, so Windows shows a verified publisher instead of an "unknown publisher" warning.

## Version v1.6.0 — November 5, 2026

### New Features

- **Shared comps keep their Discord post up to date.** When you share a comp to a Discord channel or forum, AxiForge now remembers that post. Rename the comp or one of its builds, add or remove builds, or move builds between lines, and the existing post updates on its own after the change publishes, without a new post.
  - Forum posts keep their original thread title (Discord doesn't let webhooks rename threads), but the comp's title inside the post updates.
  - Comps shared before this version aren't tracked yet. Share them once more and they'll stay in sync from then on.
  - If you delete the post in Discord or remove the webhook in Settings, AxiForge stops updating it.

## Version v1.5.1 — October 26, 2026

### Bug Fixes

- **Trait lines show their background art again.** Spec panels in the editor and on published pages loaded their art from the Guild Wars 2 wiki, so they went blank whenever the wiki was down. They now load it from the official GW2 API, the same place skill and trait icons come from.

## Version v1.5.0 — October 8, 2026

### New Features

- **Choose your library columns.** In the library's table view, right-click the header or use the new adjustments button to pick which columns show and drag them into the order you want. New optional columns: **Path**, **Owner** (for team items) and **Published**. Elite Spec and Mode can now be sorted. Your choice is remembered.
- **Every team publishes to one place.** A shared build used to publish to whichever member saved it last, so its link kept showing that member's copy. Now each team publishes to its owner's account (or the team's org), and every link to a team build shows the same, current version.
  - The team owner's AxiForge adds members as collaborators automatically, and a member's AxiForge accepts the invite the first time it publishes. Nobody has to do anything by hand.
  - Team builds and comps a member published under their own account move to the team's home in the background. Links shared before the move keep working and open the current version.
  - If a member can't publish to the team's home yet, their saves wait instead of publishing somewhere else, and the Copy link button says why.

### Bug Fixes

- **Imports publish like any other save.** Builds and comps imported from a chat link, gw2skills, a published link or a comp share code now publish right away, instead of waiting until you edit them.
- Expanded folders in the library table now sort the same way as the top level.

## Version v1.4.0 — October 8, 2026

### New Features

- **Saving publishes.** Saving a build or comp now publishes it in the background a few seconds later, so your shared links always show what you last saved. You no longer need to press Publish. Changes saved close together go out in a single upload. If you're offline or signed out, saves wait and publish once you're connected again.
- **Copy link replaces Publish.** The editor, the comp board and the library menu now have a **Copy link** button. It shows whether the link is up to date or still publishing, and copies the link once the latest save is live. It reads **Retry** if a publish failed, and **Set up publishing** if you haven't connected publishing yet.
- **One-time prompts.** After you update, AxiForge offers once to publish the builds and comps you've never shared. For a build someone else published, it asks on the first save whether to publish your own copy or keep linking to theirs, and remembers your answer.
- **Links show the newest version right away.** Published pages now load the latest save directly instead of a copy that could be about 5 minutes old.
- **Smaller, faster published pages.** Published data is now compressed, and comps link to their builds instead of carrying a copy of each one. Your existing pages are re-encoded in the background after you update. Links you've already shared keep working.

### Bug Fixes

- **A deliberately blank trait line stays blank.** Builds imported with an empty trait line used to gain that line's first trait in the editor, on the published page and in comp coverage.
- **Comps no longer show an empty list at startup.** Opening Comps while the app was still loading could show "No compositions yet" until something else refreshed the page.
- **Copy Discord text includes the current link.** Copying right after a save now waits for the publish, so the text never links an old version or leaves the link out.
- The library's Discord menu item **Copy Link** is now called **Copy Discord text**, so it isn't confused with the new Copy link.
- Archived builds and comps are no longer published automatically.

### Other Changes

- Loading indicators now use the same animated bar throughout the app.

## Version v1.3.1 — October 6, 2026

### Fixes

- If access is revoked and AxiForge can't save that to disk, it now restarts straight into the block screen, so nothing keeps running behind it. Before, the block screen covered an app that was still running.

## Version v1.3.0 — October 5, 2026

### Access check

AxiForge now checks a public access list when it starts and every few hours. Access to the Axi apps can be revoked for accounts, guilds or Discord servers that violate the terms of use, and a revoked install shows a block screen instead of the app.

The list is downloaded from `config.axi.link` and holds only one-way hashes. AxiForge checks your GitHub user ID and the Discord servers your webhooks post to against it on your device and never sends them anywhere. To find a webhook's server, it sends an unauthenticated request to the webhook URL on discord.com.

If the list can't be reached, AxiForge keeps working as before. The README has a new **Access** section that spells out exactly what is checked and how to appeal.

## Version v1.2.1 — October 5, 2026

### Fixes

- **Published builds no longer lose their gear stats.** A build imported from an `.axicode` or a gw2skills link with the same stats on every piece (for example all Minstrel's) showed its stats in the editor, but the published page showed the gear with no stats and got the attributes wrong. The stats are now carried through when you save and publish the build, and published pages fill them in too. Republish an affected build to correct the attribute totals on its page. It will show as *Out of date* after you update.

## Version v1.2.0 — October 4, 2026

### New Features

- **See at a glance what's published and what has changed since.** Builds and comps now show whether they're published and whether the published page is still current. In the library, a globe mark appears beside each published item: one colour for *Published*, another for *Out of date*. The build and comp editors show the same mark with a label, including *Not published* for items you haven't shared yet. A comp also reads *Out of date* when one of its builds has changed since you published it, even if the comp itself hasn't. Status is based on the content itself, not on when an item was last saved. So a team sync, or an edit you undo, no longer makes something look out of date when it isn't. Items published before this update are checked once at startup and start out as *Published*; anything you change after that is marked *Out of date*.
- **Filter the library by publish status.** A new filter in the library toolbar shows only published, out-of-date or unpublished items. On the comps page, the Status filter and the chip on each comp now have three states (*Published*, *Out of date* and *Draft*) instead of two.

### Bug Fixes

- **Publishing a build no longer re-uploads comp pages it doesn't own.** When you republished a build, AxiForge also re-uploaded every comp that contained it, including comps a teammate had published. Now it only refreshes the comp pages you published yourself.
- **A duplicated or pasted build or comp now starts out unpublished.** Copies used to inherit the original's published state, so they showed as published even though the copy had never been shared.

## Version v1.1.6 — October 4, 2026

### Fixes

- **Published comp pages no longer cram the builds into a narrow strip.** On a wide screen the party lines took most of the page and left the builds a fixed sliver, so every build card wrapped its skills onto three rows and cut off its name and chat code. The party lines now take only the room they need and the builds get the rest, one build per row, with all ten skills on a single line. Your published comps pick up the new layout the next time you publish anything.

## Version v1.1.5 — October 4, 2026

### Fixes

- **A team folder could vanish from your view while your teammates still saw it.** If you belong to more than one team and the same folder had ended up in two of them, which running the move from the old GitHub sync twice could cause, AxiForge showed it under whichever team happened to sync last and dropped it from the other. Your teammates kept seeing it in their team, while for you it seemed to be missing. A folder now stays in the team it's in until that team actually lets go of it. A deletion in one team no longer removes your copy from another. And a folder a teammate moves between two teams you're both in can no longer get lost in your trash halfway through the move.

## Version v1.1.4 — October 3, 2026

### Improvements

- **A chat code that had to leave something out now tells you what.** Since v1.1.3, a build holding a skill, trait or other piece the game's API no longer recognises still copies — just without that piece. But the copy looked exactly like a complete one, so there was no way to know the code you pasted was missing something. Now a warning names each gap, for example *"Chat code copied without 1 entry the GW2 API doesn't recognize: utility 1 skill 999999"*, so you can find and replace it. It appears wherever you copy a chat code: the button beside the build title, the Share menu, the library's right-click menu and the web Playground.

## Version v1.1.3 — October 3, 2026

### Fixes

- **One out-of-date skill or trait no longer costs you the whole chat code.** If a build held anything the game's API no longer recognises — a skill since removed from the game, a build saved on an older patch, a hand-edited `.axicode` — copying its chat code simply failed. Now the code is made without just that piece: an unknown trait leaves its own tier empty, an unknown specialization leaves its line empty, and an unknown skill, pet, legend or weapon leaves its slot empty, while everything else copies as normal. A failed connection to the API is still reported as a failure rather than quietly producing a code with gaps in it.

## Version v1.1.2 — October 3, 2026

### Fixes

- **Copying a chat code failed for any build with an unfilled trait line.** Both *Copy chat code* in the Share menu and the chat-link button beside the build title just reported a failure, and the reason was the build rather than the button: an empty specialization slot was being sent to the game's API as specialization number zero, which does not exist, and that one bad lookup threw away the entire code. An open trait line is now left open, so a part-built build copies the lines it does have. A second fault went with it — once a code had been made for a build, the same code was handed back on every later copy no matter how much the build had changed since, so an edit could be copied as the version before it.

## Version v1.1.1 — October 3, 2026

### Fixes

- **The app window could not be resized.** Rounding the window's corners in v1.1.0 made the window transparent, and a transparent window has no resize border — the rounded corners cost the whole gesture. Every edge and corner can be dragged again, and they follow the curve rather than sitting in a square outside it. A maximized window leaves them alone, as it should. macOS never lost its native border and is unchanged.
- **Permissions set for one person in a team folder could not be removed.** The row disappeared when you cleared it and was back the next time the dialog was opened, and the server never heard about it. The confirmation question was opening *behind* Manage Team, so the click meant for its Remove button landed on the backdrop instead and closed the team dialog. Confirmations now open above whatever dialog asked them. Two older faults are fixed with it: a person's permissions used to outlive their membership, so the folder could keep listing an exception for somebody no longer in the team, and that stale level — including a *No access* or a *Delete* — came back into force if they rejoined with the invite code or were demoted from owner.

## Version v1.1.0 — October 1, 2026

### Pick how AxiForge looks
Settings has a new **Surface** control with three choices. **Axi** is what AxiForge has always looked like — flat and outlined, square corners, hard offset blocks instead of blurred shadows — and it stays the default, so nothing changes unless you go looking. **Flat** keeps those shapes but rounds the corners and uses real shadows. **Glass** makes panels translucent, with depth and blur behind them.

Your choice sticks between launches and repaints the whole app immediately — panels, buttons, modals, the window frame.

### Fixes
- On Flat and Glass the window's rounded corners are now actually round; the page used to paint square corners over them.
- Modal dialogs on Glass were see-through holes you could read the app through. They now get the surface's own backing, so a dialog reads as a sheet sitting above the page.
- The large AxiForge wordmark that sat behind the app is gone.

## Version v1.0.3 — September 25, 2026

### Bug Fixes

- **Publishing something a teammate had already published showed an error instead of asking.** Items in a team folder publish under whoever presses Publish, so when the last publish came from someone else the app is meant to explain that a new link will be made and the old one will stop updating, then let you decide. That question never reached the screen — the publish stopped with a raw `PUBLISHED_BY_OTHER` error. The question is back, and answering it publishes under your account as it always should have.

## Version v1.0.2 — September 25, 2026

### Bug Fixes

- **Notes were written on the page instead of on a panel.** In the app the writing field was painted the page's own dark grey inside the panel around it, so the text sat in a hole rather than on a surface, and switching to the preview moved the ground out from under it. On a published build page the notes had no panel at all — they landed directly on the page while every other section was framed. Notes are now one raised surface in both places, and the editor and the preview share it.

## Version v1.0.1 — September 25, 2026

### Bug Fixes

- **The build title bar went lopsided once the tags wrapped.** A build with enough tags to fill a second line stretched the title field and the profession picker to match it, leaving two tall empty boxes beside the tags. Each field now keeps its own height, and tags gets the width the other two were not using.
- **The health figure is red again.** The new look had drawn it in the same ink as everything around it. It is filled red, the colour the game gives it, so the number is findable before it is read.
- **Trait icons and the specialization emblem lost the box drawn around them.** The artwork is already a finished shape; a square control border around it framed nothing. A chosen trait is marked by an accent rule beneath it instead.
- **The class and elite-spec stamp is back in the middle of the equipment view.** It is drawn at full strength in the icon's own colours, and on a published page that carries a theme it takes that theme's accent.

## Version v1.0.0 — September 24, 2026

AxiForge leaves beta. The version number in the title bar is the badge that used to say so.

### New Features

- **A new look.** The app's chrome, library, compositions, build editor, published build pages and web playground have been redrawn in the axi-design language: flat surfaces outlined in ink, hard offset blocks instead of blurred shadows, square corners, and one typographic scale. Colours in those surfaces are named tokens rather than literals, so your accent choice reaches parts of the interface it never used to. The dialogs keep their previous look for now.
- **The editor reads more plainly.** A few pieces changed shape as well as colour. The health orb is now a square reading tile with the HP figure at its centre, instead of a glowing globe with a fill behind the number. Attunement and upgrade-kind buttons lost their hues -- each already prints its element or its kind, and the one that is chosen is now filled instead. Equipment slot rows are drawn as the panel's interior, separated by hairlines, and stand up as a control only under the cursor or the keyboard. The damage breakdown's category chips are one outlined shape rather than eleven colours, and the profession watermark behind the equipment columns is gone.
- **A wider, resizable library sidebar, and comps in two columns.** The folder sidebar can be dragged to the width your folder names actually need — double-click the handle, or press Home on it, to snap back. The comps list fills the pane as a two-column grid instead of one narrow column.
- **Settings moved onto the left rail.** It sits with the rest of the app's destinations instead of in the title bar, which now carries only the version and the update status.

### Bug Fixes

- **Icons inside buttons were drawing at zero size.** Every icon sitting inside a button collapsed to nothing, so several buttons showed their label with an empty gap beside it.
- **Collapsing the library sidebar emptied the content pane.** The build list disappeared until you expanded the sidebar again.
- **A filter menu's first open landed against the left edge of the window** instead of under the control that opened it, and the filter triggers drew two dropdown arrows.
- **The library table header only looked locked to the top** — it scrolled away with the rows underneath it.
- **The signed-in username drew in the browser's default font** rather than the app's.
- **A composition's self-boon toggle opened inverted**, showing the opposite of the state it was in.

## Version v0.24.0 — September 19, 2026

### New Features

- **A team can now publish to its own GitHub organisation.** Until now every publish went to whatever owner you picked in Settings → Publishing, so a comp sitting in a shared team folder landed on the account of whoever happened to press Publish rather than the team's. A team owner can now set the team's GitHub organisation once in Manage Team → Team → Publishing, and from then on anything published out of that team's folders goes there, for everyone on the team. Your own setting still applies to everything outside a team, and a team with no organisation set behaves exactly as before.

## Version v0.23.0 — September 19, 2026

### New Features

- **Traits that cast a skill now show that skill's tooltip too.** Hovering a trait like Medic's Feedback told you the trait procs Feedback, but nothing about what Feedback actually does — you had to go find the skill yourself. The proc'd skill's full card now sits stacked above the trait's, the way the game shows it.
- **Trait bonuses that need a boon only count when you've assumed that boon.** Plenty of traits only hand out their stats while you have Quickness, Regeneration, Resolution, Alacrity, or enough Might — and the attribute panel was counting them unconditionally, so builds read higher than they play. Those bonuses now follow the assumed-boon toggles, and the attribute breakdown says which boon each one is waiting on. The boon picker marks the boons your traits actually care about and keeps them visible instead of hiding them behind the expander, so you can see at a glance what's worth assuming for this build.

### Bug Fixes

- **A shared comp could be published to your own GitHub instead of your team's.** Choosing an owner in Settings → Publishing only took effect if you then ran Setup Publishing — pick your team's organisation, close the dialog, and everything still went to your personal account. The choice is now saved the moment you make it. Separately, publishing always asked GitHub to create the builds repository as if it were a personal one, so the first publish to an organisation created the repo on your own account and then hung waiting for it to turn up under the organisation. Both the owner and the kind of owner are now used consistently.
- **Trait internal cooldowns were being shortened by Alacrity.** The new proc'd-skill card treated a trait's internal cooldown like a skill recharge and knocked 25% off it whenever Alacrity was assumed. Alacrity doesn't affect trait cooldowns, and the displayed number now matches the game.

