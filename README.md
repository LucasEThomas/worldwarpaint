# worldwarpaint

#### Paint the World!

You build towers that spread your color across the map. The land you hold pays income, and you spend it to build further. The client is one Phaser 2 game (vendored 2.4.8 plus phaser-plugin-isometric): the lobby and the match are both Phaser states. Node 22 and Node 24 are the versions this tree is tested on (see `.nvmrc` and `engines`).

The longer plan, a single-player campaign ladder beside this multiplayer mode, is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Setup

Install [Node.js](https://nodejs.org/) 22 or newer, then from the repository root:

```
npm install
```

That installs the app and the game code (npm workspaces).

## Run

```
npm start
```

That serves the built client. Build it first with `npm run build` (the test script and the Docker image do this). For day-to-day work, `npm run dev` starts the same Node server and a Vite dev server on port **5173**. Vite reloads the page when the client changes and proxies `/lobby`, `/game`, and `/healthz` to the Node server, so sockets stay on one origin.

`make` does the same thing as `npm start`. One process listens on `PORT` (default **8080**) and serves everything on that origin:

- `http://localhost:8080` — the client
- `ws://localhost:8080/lobby` — the lobby
- `ws://localhost:8080/game` — the match (250ms tick)
- `http://localhost:8080/healthz` — liveness, plain text `ok`

The client builds the socket URLs from the page itself (`ws:` on `http`, `wss:` on `https`), so the same files work on localhost and behind HTTPS on fly.dev.

Open the page in two browser windows. `127.0.0.1` works the same as `localhost`.

## How to play

1. Type a name and pick a color. Each color can only be taken once. The first person in the lobby is the host.
2. Share the page address to invite a friend. Click **READY** when you are set. **START GAME** begins a server-side match for everyone in the lobby. The host can start at any time, including alone: a practice painter joins a one-player match and builds sprinklers on its own paint. Anyone else can start once every player is ready.
3. The first visit shows a short how-to. **GOT IT** dismisses it on that browser. **HOW TO PLAY** opens it again.
4. The match opens on your paint. Pick a tower on the left, then click your own color. A green ghost can be built there. A red ghost cannot. A sprinkler costs $45 and spreads paint. A sniper costs $90 and shoots enemy towers. A healer costs $90 and repairs yours. You start with $100. The server refuses a tower you cannot afford or that is not standing on your paint. Drag the map, or use the arrow keys, to look around.
5. Owned land pays income, shown as `+$` per second. More paint, more income, more towers. The scoreboard shows each player's territory against the **30%** goal, plus the match clock.
6. The first player to own **30%** of the map wins. If nobody gets there, the player with the most paint when the **10 minute** clock runs out wins. A tie is a draw. The end screen says whether you won or lost. **PLAY AGAIN** returns you to the lobby for a rematch.

`MATCH_DURATION_MS` and `WIN_TERRITORY_PERCENT` change the clock and the domination line. For example, a one-minute match:

```
MATCH_DURATION_MS=60000 npm start
```

`#between-matches-ad` is an empty placeholder on the lobby and on the match-end screen. Nothing is loaded into it, and it stays hidden while it is empty.

## Tests

```
npm test
```

That syntax-checks the servers and the client, runs the lobby, economy, territory, and win-check tests, checks the Fly skip/fail scripts against a fake `flyctl`, and runs two headless clients through a lobby, a match start, and a round of sprinkler fire on one port.

Continuous integration runs `npm test` on Node 22 and Node 24. The Docker image check runs once, on Node 22.

## Deploy

Fly.io app `worldwarpaint`, organization `personal`, region `dfw`. One `shared-cpu-1x` Machine with 256 MB. The match is stored in memory, so the app stays on that single Machine: `auto_stop_machines` is `"off"`, deploys pass `--ha=false` (Fly would otherwise create two Machines on the first deploy), and there is no volume. A restart starts a fresh match.

The public URL after the first deploy is `https://worldwarpaint.fly.dev`. The page, `/lobby`, `/game`, and `/healthz` are all on that origin.

No token is stored in this repository. CI never prints `FLY_API_TOKEN`. Nothing here runs `fly` until that secret exists.

### One-time setup

Install [flyctl](https://fly.io/docs/flyctl/install/) and the [GitHub CLI](https://cli.github.com/), then log in (`fly auth login` and `gh auth login`).

1. Create an **org** deploy token. An app-scoped deploy token cannot create the app, and the app does not exist yet. Copy the whole line flyctl prints, including the `FlyV1 ` prefix and the space after it. `--expiry` is optional; this one is a year, and the default is much longer.

```
fly tokens create org --org personal --name "worldwarpaint github" --expiry 8760h
```

2. Store it as the `FLY_API_TOKEN` repository secret. The quotes matter, because the token contains a space:

```
gh secret set FLY_API_TOKEN
```

Paste the token at the prompt, or pass it on stdin so it stays out of shell history:

```
gh secret set FLY_API_TOKEN < token.txt
```

3. Push to `master`, or run **Actions → Fly bootstrap**. Either path runs `fly apps create worldwarpaint --org personal` and then `fly deploy --remote-only --ha=false`.

If create says the app already exists, the deploy continues. If the name has already been taken or is not available, the job runs `flyctl status --app worldwarpaint` and deploys only when that succeeds. A name owned by someone else fails the job. Pick another name with `FLY_APP_NAME` and set the same name as `app` in `fly.toml`.

You can do that create-and-deploy by hand instead of the workflow:

```
fly apps create worldwarpaint --org personal
fly deploy --ha=false
```

`fly launch --no-deploy` also works from a checkout that already contains this `fly.toml`. Decline the prompt if it offers to overwrite `fly.toml` or the `Dockerfile`. The first real release is still `fly deploy --ha=false` (or the bootstrap workflow).

### Pushes to master

The test workflow runs `npm test` on Node 22 and Node 24, builds the image once, and plays two headless clients against it. On a push to `master`, after those pass, it deploys.

That deploy does nothing when `FLY_API_TOKEN` is unset. When the secret is set, it creates `worldwarpaint` in the `personal` org if this token does not already have that app, then deploys one Machine. flyctl is non-interactive (`--yes`, `--wait-timeout 5m`), and the deploy job stops after 15 minutes so a hung builder cannot sit there.

If a Machine was ever scaled up, put it back to one before the next match:

```
fly scale count 1 --ha=false
```

## Not in this version

`ideas.txt` is the raw wishlist: mobile units and heroes, extra towers, paint wells, decks of cards, and capture the flag. None of that is in the match. [docs/ROADMAP.md](docs/ROADMAP.md) turns that list, and the campaign direction, into phases that keep this multiplayer mode working.
