"use strict";

class Player {
    constructor(id, ws, clrName, clr, onCensusVote, onInitSync, onDisconnect, onNewTower, onDestroyTower, onManualSplatter, onUnitDestination) {
        this.ws = ws;
        this.id = id;
        this.clr = clr;
        this.clrName = clrName;
        this.name = '';
        this.spawn = null;

        this.onCensusVote = onCensusVote;
        this.onInitSync = onInitSync;
        this.onDisconnect = onDisconnect;
        this.onNewTower = onNewTower;
        this.onDestroyTower = onDestroyTower;
        this.onManualSplatter = onManualSplatter;
        this.onUnitDestination = onUnitDestination;

        if (ws) {
            ws.on('close', ()=>{
                this.onDisconnect(this);
                this.ws = null;
            });
            ws.on('message', (data)=>{
                var message = readClientMessage(data);
                if (!message) {
                    console.warn('ignoring malformed game message');
                    return;
                }
                try {
                    this.messageRxvd(message);
                } catch (err) {
                    console.warn('error handling game message:', err && err.message);
                }
            });
        }
    }

    messageRxvd(data) {
        if (data.event === 'census vote') {
            this.onCensusVote(this, data);
        } else if (data.event === 'initsyncClient') {
            this.onInitSync(this, data);
        } else if (data.event === 'new tower') {
            this.onNewTower(this, data.x, data.y, data.type, data.owner);
        } else if (data.event === 'destroy tower') {
            this.onDestroyTower(data.id);
        } else if (data.event === 'manual splatter') {
            this.onManualSplatter(this, data.x, data.y, data.radius, data.owner);
        } else if (data.event === 'unit destination' || data.event === 'tower destination') {
            this.onUnitDestination(this, data.id, data.x, data.y);
        }
    }

    initSyncServer(players, units, map, bitmap) {
        this.wsSend({
            event: 'initsyncServer',
            playerClr: this.clr,
            playerClrName: this.clrName,
            playerName: this.name,
            playerID: this.id,
            spawn: this.spawn,
            endsAt: this.matchEndsAt || null,
            durationMs: this.matchDurationMs || null,
            winPercent: this.matchWinPercent,
            players: players,
            units: units,
            terrainMap: map.terrainMap,
            floorColors: bitmap
            //objectMap: map.objectMap // houses, trees, etc (anything with depth)
        });
    }
    syncNewUnit(unit) {
        this.wsSend({
            event: 'sync-addUnit',
            unit: unit.toJSON()
        });
    }
    syncNewEvents(schedule) {
        this.wsSend({
            event: 'scheduleEvents',
            schedule: schedule
        });
    }
    syncMoney(amount, rate) {
        this.wsSend({
            event: 'syncMoney',
            amt: amount,
            rate: rate
        });
    }
	syncNewPlayer(player){
		this.wsSend({
            event: 'newPlayer',
            player: player
        });
	}
    syncRemoveUnit(id) {
        this.wsSend({
            event: 'sync-removeUnit',
            id: id
        });
    }
    syncMatchStatus(status) {
        this.wsSend(status);
    }
    syncMatchEnd(result) {
        this.wsSend(result);
    }
    rejectAction(message) {
        this.wsSend({
            event: 'actionRejected',
            message: message
        });
    }
    syncPlayerLeft(id) {
        this.wsSend({
            event: 'playerLeft',
            id: id
        });
    }
    requestBitmap(callback){
       	this.wsSend({
            event: 'requestBitmap'
        }); 
        callback();
    }
    // creates a dictionary for sending player info to the client
    toJSON() {
        return {
            id: this.id,
            name: this.name,
            clr: this.clr,
            clrName: this.clrName
        };
    }
    wsSend(data){
        if(this.ws && this.ws.readyState == this.ws.OPEN){
            this.ws.send(JSON.stringify(data));
        }
    }
}

function readClientMessage(data) {
    try {
        var text = typeof data === 'string' ? data : (Buffer.isBuffer(data) ? data.toString('utf8') : String(data));
        var parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed;
    } catch (err) {
        return null;
    }
}

module.exports = Player;