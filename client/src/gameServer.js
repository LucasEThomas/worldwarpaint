import { game } from './state.js';
import { sameOriginWebSocket } from './utility.js';
import { showNotice, focusOnSpawn, showEndScreen } from './game.js';
class gameServer {
    constructor(transport) {
        game.units.onUnitKilled = (id) => this.destroyTower(id);
        if (transport) {
            this.ws = transport;
            this.ws.onmessage = (e) => this.serverMessage(e);
            this.ws.onclose = function () {};
            transport.start();
            this.initialSync();
            return;
        }
        this.ws = new WebSocket(sameOriginWebSocket('/game'));
        this.ws.onopen = () => this.initialSync();
        this.ws.onmessage = (e) => this.serverMessage(e);
        this.ws.onclose = () => {
            if (!game.matchOver && game.state && game.state.current === 'Play') {
                showNotice('Disconnected from the match.');
            }
        };
    }

    initialSync() {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.ws.send(JSON.stringify({
            event: 'initsyncClient',
            playerType: game.player.type,
            playerID: game.player.id,
            playerName: game.player.name,
            playerClrName: game.player.clrName
        }));
    }

    serverMessage(event) {
        var data = JSON.parse(event.data);

        if (data.event === 'initsyncServer') {
            game.terrainRenderTexture.renderTerrainTexture(data.terrainMap);
            game.player.clr = data.playerClr;
            game.player.clrName = data.playerClrName;
            if (data.playerName) game.player.name = data.playerName;
            if (data.spawn) {
                game.player.spawn = data.spawn;
                focusOnSpawn(data.spawn);
            }
            if (data.endsAt) game.matchEndsAt = data.endsAt;
            if (data.durationMs) game.matchDurationMs = data.durationMs;
            if (typeof data.winPercent === 'number') game.matchWinPercent = data.winPercent;
            game.players.setPlayers(data.players);
            game.player.id = data.playerID;
            document.cookie = 'pid=' + game.player.id + ';';
            data.units.forEach((unit) => {
                game.units.newTower(unit.x, unit.y, unit.id, unit.ownerId, unit.type);
            });
        } else if (data.event === 'scheduleEvents') {
            game.eventQueue.queueEvents(data.schedule);
        } else if (data.event === 'syncMoney') {
            game.money.amount = data.amt;
            game.money.rate = data.rate;
        } else if (data.event === 'newPlayer') {
            game.players.addPlayer(data.player);
        } else if (data.event === 'sync-addUnit') {
            game.units.newTower(data.unit.x, data.unit.y, data.unit.id, data.unit.ownerId, data.unit.type);
        } else if (data.event === 'sync-removeUnit') {
            game.units.forgetUnit(data.id);
        } else if (data.event === 'actionRejected') {
            showNotice(data.message);
        } else if (data.event === 'matchStatus') {
            game.timeLeftMs = data.timeLeftMs;
            game.timeLeftAt = Date.now();
            game.standings = data.standings || [];
            if (typeof data.winPercent === 'number') game.matchWinPercent = data.winPercent;
            if (typeof data.flagHeldMs === 'number') game.flagHeldMs = data.flagHeldMs;
            if (typeof data.flagHoldMs === 'number') game.flagHoldMs = data.flagHoldMs;
        } else if (data.event === 'matchEnd') {
            game.standings = data.standings || game.standings;
            if (window.campaignRun && window.showCampaignResult) window.showCampaignResult(data);
            else showEndScreen(data);
        } else if (data.event === 'matchClosed') {
            showNotice(data.message || 'The match is closed.');
        }
    }

    createTower(x, y, type, owner) {
        this.ws.send(JSON.stringify({
            event: 'new tower',
            x: x,
            y: y,
            type: type,
            owner: owner
        }));
    }
    destroyTower(id) {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.ws.send(JSON.stringify({
            event: 'destroy tower',
            id: id
        }));
    }
    sendCensusData(tiles) {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.ws.send(JSON.stringify({
            event: 'census vote',
            votes: tiles
        }));
    }
    manualSplatter(x, y, radius, owner) {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.ws.send(JSON.stringify({
            event: 'manual splatter',
            x: x,
            y: y,
            radius: radius,
            owner: owner
        }));
    }
    moveHero(x, y, unitId) {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.ws.send(JSON.stringify({
            event: 'unit destination',
            id: unitId,
            x: x,
            y: y
        }));
    }
}
export { gameServer };
