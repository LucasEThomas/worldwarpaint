# Roadmap

Paint the World! stays a tower game about spreading color. The next direction is a single-player incremental campaign: a ladder of maps, each with its own objective and a juicier reward, plus a roguelite skill tree spent between runs. Multiplayer stays in the game the whole way. Co-op and a richer PvP mode come after the campaign is fun alone.

This is a plan, not a build. `ideas.txt` is still the raw wishlist. Nothing in that file is in the match yet.

## What already exists

The client is one Phaser 2.4.8 game (plus phaser-plugin-isometric). The lobby and the match are Phaser states. A Node process on one port serves the page, `/lobby`, `/game` (250ms tick), and `/healthz`. Fly runs one Machine. The match lives in memory. A restart drops it.

The economy and the win check are server-authoritative. `shared/sim/rules.js` holds starting money, tower costs, the 30% line, and the 10-minute clock, read from `shared/sim/content.js`. `shared/sim/matchRules.js` (`evaluateMatch`) ends the match on domination or on the clock. `shared/sim/Game.js` refuses a tower that is off your paint or that you cannot afford. The client draws paint; it does not get to invent money. Multiplayer runs that sim on the server. The same files are in the browser bundle.

A one-player lobby match already gets an opponent. `shared/sim/Bot.js` (`PracticeBot`) is a painter with no socket. It wakes inside that match, spends the same money, and places sprinklers only on paint it owns. Two or more humans do not get a bot. That tick is the slot a later campaign enemy can grow from. It is not a campaign yet.

The browser already remembers one piece of local state: the how-to dismissal in `localStorage`. There is no account system and no save of match progress.

Today's towers are the sprinkler ($45), the sniper ($90), and the healer ($90). The only objectives are "reach 30%" and "have the most paint when the clock ends."

## Keep the current multiplayer working

Every phase below leaves this path intact:

- `/lobby` and `/game`, the host and ready rules, and the practice painter for a one-human lobby match.
- The default 30% / 10-minute win check for that match.
- Server authority for multiplayer money and placement.
- The empty `#between-matches-ad` slot.
- Phaser 2. No rewrite, no new accounts, no new paid services.

The campaign is a new door from the lobby. It does not replace **START GAME**.

## Architecture

### Campaign runs on the player's machine

The server holds one match at a time (`game_server/game_server.js`). A second visitor is told a match is already in progress. That slot is the multiplayer match, including the practice painter. A campaign run must not take it. One Fly Machine with an in-memory match also cannot be the save file for a ladder.

So a campaign run is local:

- Same Phaser client and the same paint renderer.
- A local driver feeds the client the same kinds of events the server already sends (opening splatters, new towers, the clock).
- Money, placement legality, and the objective check follow the same rules as the server. `evaluateMatch` is already a pure function. Per-map numbers replace the global 30% and 10 minutes.
- The rival on a campaign map is a local `PracticeBot`-style tick, not a second websocket. Later mobs are more ticks beside it.
- Multiplayer keeps using `/game`. When co-op arrives, the server runs this same driver for a private room. The content does not get a second copy of the rules.

Cheating a local save is possible. That is acceptable for a single-player ladder. Multiplayer money stays on the server.

### Save in localStorage

One versioned JSON blob, next to the how-to flag. Suggested shape:

```json
{ "v": 1, "pigment": 0, "cleared": {}, "unlocks": {}, "skills": {} }
```

`pigment` is the meta currency, distinct from a match's `$`. Clearing a map adds pigment. The skill tree spends it between runs. Losing a run does not wipe the blob. Bump `v` when the shape changes, and keep a short migration per version so a live player's ladder is not silently erased.

No login. No server profile.

### Data, not more hardcoded towers

Towers, maps, objectives, mobs, and abilities should be plain data the sim reads. Today the three towers are special cases in `rules.js` and three unit classes. New content should be a record (id, cost, behavior, blurb) plus a small behavior function, so a map file can say "this flag unlocks `stamp`" without a new win-check function.

P1 can ship with two objective types and three maps even if the tower list is still the current three. The data shape should exist in P1 so P2 is adding records, not inventing a format.

### Suggested home

| Piece | Where | Notes |
| --- | --- | --- |
| Map, objective, tower, mob records | `shared/sim/content.js` | Plain data. Towers and the live match read it now. |
| Simulation | `shared/sim/` | The same Game, census, bank, towers, and practice painter run in Node and in the browser bundle. |
| Client | Vite (`npm run dev`, `npm run build`) | ES modules. Phaser 2 stays a vendored global. Production files land in `app_server/dist`. |
| Local match driver | client module the Play state can run without `/game` | Calls the shared sim. Emits the events Play already understands. |
| Rival and, later, mobs | ticks beside the driver | Same idea as `PracticeBot`: act through the rules, do not invent paint for free. |
| Ladder, pigment, tree UI | new Phaser state next to Lobby and Play | Lobby gets a campaign button. **START GAME** stays the multiplayer door. |
| Save | `localStorage` key, versioned | Pigment, clears, unlocks, skills. |

P1 runs this shared sim in the browser for a campaign match. Leave the WebGL paint path and the multiplayer socket where they are.

## Phases

Each phase is meant to deploy on its own to the live site, with multiplayer still playable.

### P1 — Campaign shell, three maps, two objectives, pigment

Shipped:

- [x] **CAMPAIGN** in the lobby, and the ladder returns you there
- [x] Three maps, rising pigment, later maps locked until the previous one is cleared
- [x] Percent before time (`The First Drip` at 3%, `Patio Rival` at 8%)
- [x] Capture the flag (`Can on the Hill`), which saves a Stamp unlock
- [x] Pigment in `localStorage` (`wwp-campaign`), including a smaller consolation on a loss
- [x] The run is the shared sim in the browser. The lobby match still uses `/game`

A **CAMPAIGN** button in the lobby opens a ladder. Three maps run locally with the three current towers.

Objectives:

1. **Percent before time.** The match rule already implemented, with per-map percent and clock. `evaluateMatch` is the check.
2. **Capture the flag.** One marked spot on the map. Paint it and hold it. The reward is a tower unlock (the unlock can be displayed in P1 and become buildable in P2). This is the single-player version of the capture-the-flag idea, not the multiplayer mode.

Clearing a map banks pigment and marks the map cleared. Failing still returns the player to the ladder with a smaller pigment consolation, so a bad run moves the meta number. The end screen offers the next map and a return to the ladder, and it does not drop the player into someone else's lobby match.

Map 1 has no rival. Maps 2 and 3 include a local practice painter so the ladder is not a sandbox. The lobby's one-human multiplayer match is unchanged and still uses the server bot.

### P2 — Skill tree and more towers

Between runs, spend pigment on a small tree. Branches to sketch: **Economy** (starting money, income), **Brush** (range, splat size), **Nerve** (slower rivals, an extra ability charge once abilities exist).

Towers become data. Add the first quirky set from the content list below. A flag clear can unlock a tower the tree can also strengthen. Paint wells show up as map markers: a tower on a well pays extra, which is the "paint wells are a strategic point" idea from `ideas.txt`.

### P3 — Mobs

Enemy mobs join the local tick. Three behaviors, because those are the ones that change how a map feels:

- Spread the wrong color.
- Eat your color and leave bare ground (income falls).
- Attack towers.

Maps 4–6 are built around one behavior each, then a mix. The practice painter can still be on the map. Mobs are not lobby players and they do not open a socket. Difficulty is mostly "more, and meaner," which is the escalating-map brief.

### P4 — Abilities and short WASD moments

An ability bar for the run: aimed splats, a short haste, a stun. These are the in-game "cards" in miniature. A full deck, point values, and matchmaking wait for P5.

A few times in a map, control leaves the tower cursor. For a few seconds the player drives a character with WASD (the paint-roller and paint-gun units from `ideas.txt` are the right bodies for this). Then control snaps back to the RTS view. The joke is the switch, so the window stays short. Camera keys already exist in Play; this phase borrows them for the hero and gives them back.

### P5 — Multiplayer PvE and a richer PvP

The original lobby match is still there.

- **PvE.** A host starts a campaign map for the room. The server runs the same driver, rival, and mobs. Humans share the run. This is why P1's driver should be separable from the DOM.
- **PvP.** Deck point-value matching from `ideas.txt`: cards have a cost, a deck has a total, and the lobby pairs similar totals. Capture the flag grows into a mode: several flags, a unit that can move a flag, fog of war so heroes have to go find them. Fog of war is the expensive part. The client currently paints the whole buffer and censuses it. Treat fog as its own slice inside P5, after co-op.

Do not start P5 by turning the campaign save into a server account.

## Starter content

Names are seeds. Costs and percents get tuned when a phase is built. Rewards get juicier as the ladder goes up: pigment, then a tower, then a tree node, then a permanent bump.

### Map ladder

| Map | Phase | Objective | Pressure | Reward |
| --- | --- | --- | --- | --- |
| The First Drip | P1 | 3% before 3 min | None. The tutorial | 10 pigment |
| Patio Rival | P1 | 8% before 6 min | Practice painter | 25 pigment |
| Can on the Hill | P1 | Hold the flag 8 seconds | Practice painter | 40 pigment, unlocks Stamp |
| Well Row | P2 | Hold 2 paint wells until 20% | Wells plus a painter | 60 pigment |
| Smudge Alley | P3 | 20% before 6 min | Smudges that paint the wrong color | 80 pigment |
| Vacuum Day | P3 | Keep at least 10% for 3 min | Slugs that eat paint | 100 pigment |
| Pigeon Picnic | P3 | 20% with towers still standing | Pigeons that attack towers | 120 pigment, unlocks Sponge |
| Roller Minute | P4 | Paint a corridor the towers cannot reach, then 25% | One WASD burst, then the RTS | 150 pigment |
| Card Trick | P4 | 30% before 7 min | Abilities are the intended tool | 200 pigment and a tree node |

### Towers

| Tower | Phase | Quirk |
| --- | --- | --- |
| Sprinkler, Sniper, Healer | now | Spread, shoot, repair. |
| Stamp | P2 | Slow, huge splat. Bad at filling gaps. |
| Mosquito | P2 | Very cheap, tiny range, many of them. |
| Confetti cannon | P2 | Fast bursts in a random direction. Funny, unreliable. |
| Whiteout | P2 | Erases color, including yours if you are careless. |
| Well pump | P2 | Only on a paint well. Big income, no attack. |
| Missile | P2 | The `ideas.txt` tower: long range, slow shot. |
| Sponge | P3 | Soaks nearby enemy paint, then squeezes your color back out. |

### Mobs

| Mob | Behavior |
| --- | --- |
| Smudge | Walks a path and lays the wrong color. |
| Vacuum slug | Eats your paint. The district stops paying. |
| Pigeon | Sits on a tower and pecks until it drops. |
| Toddler | Short-lived, wanders, paints a random legal color. |

### Abilities

| Ability | Moment |
| --- | --- |
| Bucket toss | Aimed splat. The basic card. |
| Thick coat | Your towers paint harder for a few seconds. |
| Foghorn | Mobs freeze. |
| You are the roller | WASD for about four seconds. A paint roller you steer. |
| Paint gun dash | WASD for about four seconds, shorter range, faster. |

### Skill tree sketch

- **Economy:** start with more `$`; wells pay more.
- **Brush:** sprinkler range; stamp splat size.
- **Nerve:** rival places more slowly; one extra ability charge.

## Where `ideas.txt` goes

| Idea | Phase |
| --- | --- |
| Sprinkler tower | Already in the match. |
| More land, more paint income | Already in the match. The campaign keeps it. |
| Missile tower | P2 tower list. |
| Paint wells | P2 map objective and the well pump. |
| Mobile units (paint roller, paint gun) | P4 WASD bursts. Persistent squads can wait until that feels good. |
| Heroes | P4, as the body you drive during a burst. |
| Cards and decks | P4 as single abilities. P5 adds point-value decks and matchmaking. |
| Capture the flag | P1 as one flag whose reward is a tower unlock. P5 as a multiplayer mode with several flags, a unit that can move a flag, and fog of war. |
| Scroller world | Not a phase. Open question: a camera treatment on a later map, or a different board. |

## Open questions

1. **Consolation pigment.** P1 proposes a small grant on a loss so the meta number always moves. If that makes losing the best farm, pay only on a clear.
2. **Currency name.** This doc says pigment. Buckets or stars would also work. Pick one before the save key ships.
3. **Same terrain first.** P1 can reuse the current 2048 board with different spawns, clocks, and a flag marker. New terrain art can wait until a map needs a shape the current board cannot express.
4. **When to share the sim with the server.** P1 only needs a local driver. Extracting a pure module early makes P5 co-op cheaper and risks a wide refactor before the campaign is fun. Prefer a small pure core (money, placement, objectives, ticks) in P1, and leave rendering in Phaser.
5. **Flag shape.** P1 should be "paint this marked district and hold it." A hero who picks up a flag is the P5 mode, otherwise P1 depends on P4.
6. **WASD length and frequency.** A few seconds, a few times a map. If it happens every minute it stops being a surprise.
7. **Fog of war.** The client reads the whole paint buffer for the census. Fog is a rendering project of its own. It stays inside P5, after co-op.
8. **Deck matchmaking** needs people in the lobby. It should not block the single-player ladder.
9. **Save migrations.** How many old `v` values we are willing to read, and whether a breaking content change resets clears or only unknown ids.
10. **Rival strength.** Fixed per map, or scaled by the skill tree so a developed tree does not trivialize map 2? Roguelite habits say the map stays fixed and later maps are the difficulty. Confirm before P2.

## Out of scope for this plan

Building the campaign, new towers, mobs, or a second multiplayer mode. The next implementation step is P1 only, and it should land as its own change with the current lobby match still covered by the existing tests.
