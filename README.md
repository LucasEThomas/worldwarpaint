# worldwarpaint

#### Paint the World!

You build towers that spread your color across the map. The land you hold pays income, and you spend it to build further. The client is one Phaser 2 game (vendored 2.4.8 plus phaser-plugin-isometric): the lobby and the match are both Phaser states. Node 22 and Node 24 are the versions this tree is tested on (see `.nvmrc` and `engines`).

## Setup

Install [Node.js](https://nodejs.org/) 22 or newer, then from the repository root:

```
npm install
```

That installs both the app server and the game server (npm workspaces).

## Run

```
npm start
```

`make` does the same thing. `npm start` runs both processes:

- **App server** — [http://localhost:8080](http://localhost:8080) serves the client and hosts the lobby WebSocket on port **8181**.
- **Game server** — authoritative WebSocket on port **8081** (250ms tick). The lobby asks it to start a match on `127.0.0.1:8091`.

Open the page in two browser windows (or two machines that can reach this host). `127.0.0.1` works the same as `localhost`.

## How to play

1. Type a name and pick a color. Each color can only be taken once. The first person in the lobby is the host.
2. Click **READY** when you are set. **START GAME** begins a server-side match for everyone in the lobby. The host can start at any time. Anyone else can start once every player is ready.
3. The match opens on your paint. Pick a tower on the left, then click your own color. A sprinkler costs $45. A sniper or a healer costs $90. You start with $100. The server refuses a tower you cannot afford or that is not standing on your paint.
4. Owned land pays income, shown as `+$` per second. More paint, more income, more towers.
5. The first player to own **30%** of the map wins. If nobody gets there, the player with the most paint when the **10 minute** clock runs out wins. A tie is a draw. **BACK TO LOBBY** returns you for a rematch.

`MATCH_DURATION_MS` and `WIN_TERRITORY_PERCENT` change the clock and the domination line. For example, a one-minute match:

```
MATCH_DURATION_MS=60000 npm start
```

## Tests

```
npm test
```

That syntax-checks the servers and runs the lobby, economy, territory, and win-check tests. Continuous integration runs `npm ci` and `npm test` on Node 22 and Node 24.

## Not in this version

`ideas.txt` is still the wishlist: mobile units and heroes, extra towers, paint wells, decks of cards, and capture the flag. None of that is in the match.

## Notes

`www/` is an older copy of the client and is not what the app server serves. `app_server/app.yaml`, `app_server/app_server.yaml`, and `game_server/game_server.yaml` describe App Engine Managed VMs, which are no longer a deployment target. Local play does not use them.
