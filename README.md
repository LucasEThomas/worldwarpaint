# worldwarpaint

#### Paint the World!

You build towers that spread your color of paint across the map, and battle other players who are trying to spread theirs.

The client is Phaser 2 (vendored 2.4.8 plus phaser-plugin-isometric). The servers are Node. Node 22 and Node 24 are the versions this tree is tested on (see `.nvmrc` and `engines`).

## Setup

Install [Node.js](https://nodejs.org/) 22 or newer, then from the repository root:

```
npm install
```

That installs both the app server and the game server (npm workspaces). You do not need a separate install in each directory.

## Run

From the repository root:

```
npm start
```

`make` does the same thing. `npm start` runs both processes:

- **App server** — `http://localhost:8080` serves the client and hosts the lobby WebSocket on port **8181**.
- **Game server** — authoritative WebSocket on port **8081** (250ms tick).

Open [http://localhost:8080](http://localhost:8080) and click **START GAME**. A new player begins with $100 and a patch of their own paint near the opening camera, which is enough to place a tower (the sprinkler costs 45; the sniper and healer cost 90). Towers can only be placed on your own color. Pick a tower button, then click that paint.

To run one process on its own: `npm run start:app` or `npm run start:game`.

## Notes

`www/` is an older copy of the client and is not what the app server serves. `app_server/app.yaml`, `app_server/app_server.yaml`, and `game_server/game_server.yaml` describe App Engine Managed VMs, which are no longer a deployment target. Local play does not use them.
