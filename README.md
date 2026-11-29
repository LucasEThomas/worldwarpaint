# worldwarpaint

#### Paint the World!

You build towers that spread your color of paint across the map, and battle other players who are trying to spread theirs.

The client is Phaser 2 (vendored 2.4.8 plus phaser-plugin-isometric). The server is Node. Node 22 and Node 24 are the versions this tree is tested on (see `.nvmrc` and `engines`).

## Setup

Install [Node.js](https://nodejs.org/) 22 or newer, then from the repository root:

```
npm install
```

That installs the app and the game code (npm workspaces). You do not need a separate install in each directory.

## Run

From the repository root:

```
npm start
```

`make` does the same thing. One process listens on `PORT` (default **8080**) and serves everything on that origin:

- `http://localhost:8080` — the client
- `ws://localhost:8080/lobby` — the lobby
- `ws://localhost:8080/game` — the match (250ms tick)
- `http://localhost:8080/healthz` — liveness, plain text `ok`

The client builds the socket URLs from the page itself (`ws:` on `http`, `wss:` on `https`), so the same files work on localhost and behind HTTPS on fly.dev.

Open [http://localhost:8080](http://localhost:8080) and click **START GAME**. A new player begins with $100 and a patch of their own paint near the opening camera, which is enough to place a tower (the sprinkler costs 45; the sniper and healer cost 90). Towers can only be placed on your own color. Pick a tower button, then click that paint.

`npm run start:app` and `npm run start:game` start this same process. The lobby and the match are no longer separate servers.

The lobby (`#setupContainer`) is the between-matches screen. `#between-matches-ad` is an empty placeholder for a future ad. Nothing is loaded into it.

## Test

```
npm test
```

That syntax-checks the servers, checks the Fly deploy scripts against a fake `flyctl` (no network, no token), and runs two headless clients through the lobby, match start, and a round of sprinkler fire on one port.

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

3. On GitHub, open **Actions**, choose **Fly bootstrap**, and run the workflow. It runs the tests, then `fly apps create worldwarpaint --org personal` (if the name is already taken by this app, that step continues) and `fly deploy --remote-only --ha=false`.

You can do that create-and-deploy by hand instead of the workflow:

```
fly apps create worldwarpaint --org personal
fly deploy --ha=false
```

`fly launch --no-deploy` also works from a checkout that already contains this `fly.toml`. Decline the prompt if it offers to overwrite `fly.toml` or the `Dockerfile`. The first real release is still `fly deploy --ha=false` (or the bootstrap workflow).

### Pushes to master

The CI workflow runs tests, builds the image, and plays two headless clients against it. On a push to `master`, after those pass, it deploys.

That deploy exits successfully and does nothing when `FLY_API_TOKEN` is unset, and also when the Fly app does not exist yet. Set the secret and run **Fly bootstrap** once; later pushes to `master` deploy on their own.

If a Machine was ever scaled up, put it back to one before the next match:

```
fly scale count 1 --ha=false
```
