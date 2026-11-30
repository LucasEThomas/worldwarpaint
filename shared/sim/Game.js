import './Utility.js';
import { Player } from './Player.js';
import { Map } from './Map.js';
import { CensusData } from './CensusData.js';
import { Bank } from './Bank.js';
import PaintColors from '../colors.js';
import { rules } from './rules.js';
import { evaluateMatch } from './matchRules.js';
import { evaluateCampaign, stepFlagHold, claimDisc } from './campaign.js';
import { PracticeBot, BOT_NAME } from './Bot.js';
import { TOWERS } from './content.js';
import { randomId } from './randomId.js';
import { createTower } from './towers/createTower.js';

var START_BRUSHES = [0, 5, 11, 17, 23, 29, 35, 41];
var START_LEVEL = 200;

class Game {
    constructor() {
        this.map = new Map(64, 64);
        this.censusData = new CensusData();
        this.bank = new Bank(this.censusData.totalColorScores);
        this.players = [];
        this.units = [];
        this.unitlessEvents = [];
        this.openingSplatters = [];
        this.roster = [];
        this.rosterById = {};
        this.bots = [];
        this.rules = rules;
        this.state = 'idle';
        this.id = null;
        this.startedAt = null;
        this.endsAt = null;
        this.interval = null;
        this.statusTick = 0;

        this.gameState = {
            gameUnits: this.units,
            censusData: this.censusData
        };
    }

    begin(players, options) {
        options = options || {};
        // Copy so a campaign clock cannot leak into the next multiplayer match.
        this.rules = Object.assign({}, rules, options.rules || {});
        this.campaignMap = options.campaignMap || null;
        this.campaignYouId = options.youId || (players && players[0] && players[0].id) || null;
        this.flagHeldMs = 0;
        if (!Array.isArray(players) || players.length < 1) {
            return { ok: false, error: 'Need at least one player.' };
        }
        if (players.length > this.rules.MAX_PLAYERS) {
            return { ok: false, error: 'This match only seats ' + this.rules.MAX_PLAYERS + ' players.' };
        }

        var incoming = players.map(function (src) { return src; });
        // A lone visitor still gets a match: a practice painter takes the other base.
        if (incoming.length === 1 && options.practiceBot !== false) {
            var taken = [];
            if (incoming[0] && incoming[0].clrName) taken.push(incoming[0].clrName);
            incoming.push({
                id: 'bot-' + randomId(),
                name: BOT_NAME,
                clrName: PaintColors.firstFree(taken),
                bot: true
            });
        }

        var used = [];
        this.roster = [];
        var self = this;
        incoming.forEach(function (src, index) {
            var clrName = src && src.clrName;
            if (!PaintColors.byName[clrName] || used.indexOf(clrName) !== -1) {
                clrName = PaintColors.firstFree(used);
            }
            used.push(clrName);
            var color = PaintColors.byName[clrName];
            var spawn = (src && src.spawn) ? src.spawn : self.rules.SPAWNS[index % self.rules.SPAWNS.length];
            var name = String((src && src.name) || 'Painter').trim().slice(0, 16) || 'Painter';
            self.roster.push({
                id: String(src.id),
                name: name,
                clrName: clrName,
                clr: { r: color.r, g: color.g, b: color.b },
                hex: color.hex,
                spawn: { x: spawn.x, y: spawn.y },
                bot: !!(src && src.bot)
            });
        });
        this.rosterById = {};
        this.roster.forEach(function (slot) { self.rosterById[slot.id] = slot; });

        this.id = randomId();
        this.state = 'playing';
        this.startedAt = null;
        this.endsAt = null;
        this.interval = setInterval(function () {
            try {
                self.gameLoop();
            } catch (err) {
                console.error('game loop error:', err);
            }
        }, this.rules.TICK_MS);

        return {
            ok: true,
            matchId: this.id,
            players: this.roster.map(function (slot) {
                return {
                    id: slot.id,
                    name: slot.name,
                    clrName: slot.clrName,
                    clr: slot.hex,
                    rgb: slot.clr,
                    spawn: slot.spawn,
                    bot: !!slot.bot
                };
            }),
            durationMs: this.rules.MATCH_DURATION_MS,
            winPercent: this.rules.WIN_TERRITORY_PERCENT,
            towerCosts: this.rules.TOWER_COSTS,
            startingMoney: this.rules.STARTING_MONEY
        };
    }

    dispose() {
        this.state = 'disposed';
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
        this.players.forEach(function (player) {
            var socket = player.ws;
            player.ws = null;
            if (socket && socket.readyState === 1) {
                try { socket.close(); } catch (err) { /* already gone */ }
            }
        });
        this.players = [];
    }

    bindSocket(ws, id) {
        if (this.state !== 'playing') return null;
        var slot = this.rosterById[String(id)];
        if (!slot || slot.bot) return null;
        if (this.players.some(function (player) { return player.id === slot.id; })) return null;

        var self = this;
        var player = new Player(slot.id, ws, slot.clrName, slot.clr, ...[
            function () { self.onCensusVote.apply(self, arguments); },
            function () { self.onInitSync.apply(self, arguments); },
            function () { self.onDisconnect.apply(self, arguments); },
            function () { self.onNewTower.apply(self, arguments); },
            function () { self.onDestroyTower.apply(self, arguments); },
            function () { self.onManualSplatter.apply(self, arguments); },
            function () { self.onUnitDestination.apply(self, arguments); }
        ]);
        player.name = slot.name;
        player.spawn = slot.spawn;

        var json = player.toJSON();
        this.players.forEach(function (other) { other.syncNewPlayer(json); });
        this.players.push(player);
        this.bank.createAccount(player);
        this.censusData.registerVoter(player.id);
        return player;
    }

    onCensusVote(player, data) {
        this.censusData.arbiter.processVotes(player, data && data.votes);
    }

    onInitSync(player) {
        if (this.state !== 'playing' || player.synced) return;
        player.synced = true;

        if (!this.startedAt) {
            this.startedAt = Date.now();
            this.endsAt = this.startedAt + this.rules.MATCH_DURATION_MS;
        }
        player.matchEndsAt = this.endsAt;
        player.matchDurationMs = this.rules.MATCH_DURATION_MS;
        player.matchWinPercent = this.rules.WIN_TERRITORY_PERCENT;

        // The practice painter is painted in before this player's first sync,
        // so the opening message already contains the opponent and their paint.
        this.awakenBots();

        var sendPlayers = this.players.map(function (current) { return current.toJSON(); });
        // Floor colors are rebuilt from splatter events. A full bitmap is ~29MB,
        // which cannot fit the socket, and the old `players` global was never defined.
        player.initSyncServer(sendPlayers, this.units, this.map, null);

        if (!player.granted) {
            var events = this.buildStartingSplatters(player);
            var prior = this.openingSplatters.slice();
            this.openingSplatters = this.openingSplatters.concat(events);
            this.claimStartingTerritory(player);
            player.granted = true;
            if (prior.length) player.syncNewEvents([prior, [], [], [], []]);
            this.players.forEach(function (other) {
                other.syncNewEvents([events, [], [], [], []]);
            });
            this.bank.updateBankAccounts(0);
            this.bank.transmitBankStatements();
        }
    }

    buildStartingSplatters(player) {
        var events = [];
        var cx = player.spawn.x;
        var cy = player.spawn.y;
        var radius = 80;
        for (var x = cx - 64; x <= cx + 64; x += 64) {
            for (var y = cy - 64; y <= cy + 64; y += 64) {
                for (var b = 0; b < START_BRUSHES.length; b++) {
                    events.push({
                        ownerId: player.id,
                        type: 'manualSplatter',
                        x: x,
                        y: y,
                        radius: radius,
                        inputIndex: START_BRUSHES[b]
                    });
                }
            }
        }
        return events;
    }

    awakenBots() {
        var self = this;
        this.roster.forEach(function (slot) {
            if (!slot.bot) return;
            if (self.players.some(function (current) { return current.id === slot.id; })) return;
            var bot = new Player(
                slot.id,
                null,
                slot.clrName,
                slot.clr,
                function () {},
                function () {},
                function () {},
                function () {},
                function () {},
                function () {},
                function () {}
            );
            bot.name = slot.name;
            bot.spawn = slot.spawn;
            bot.isBot = true;
            bot.synced = true;
            bot.granted = true;
            self.players.push(bot);
            self.bank.createAccount(bot);
            self.censusData.registerVoter(bot.id);
            var events = self.buildStartingSplatters(bot);
            self.openingSplatters = self.openingSplatters.concat(events);
            self.claimStartingTerritory(bot);
            self.bots.push(new PracticeBot(self, bot));
            // Anyone already in the match hears about the new paint. The player
            // whose sync is in progress is not granted yet; they receive it as
            // the prior-splatters bundle after their init message.
            self.players.forEach(function (other) {
                if (other === bot || !other.granted) return;
                other.syncNewEvents([events, [], [], [], []]);
            });
        });
    }

    claimStartingTerritory(player) {
        var radius = 80;
        var cx = player.spawn.x;
        var cy = player.spawn.y;
        var minX = Math.floor((cx - 64 - radius) / 32);
        var maxX = Math.floor((cx + 64 + radius) / 32);
        var minY = Math.floor((cy - 64 - radius) / 32);
        var maxY = Math.floor((cy + 64 + radius) / 32);
        this.censusData.claimRect(player.clrName, minX, maxX, minY, maxY, START_LEVEL);
    }

    onDisconnect(player) {
        if (this.state === 'disposed') return;
        this.censusData.deRegisterVoter(player.id);
        this.bank.removeAccount(player);

        var removed = [];
        for (var i = this.units.length - 1; i >= 0; i--) {
            if (this.units[i].ownerId === player.id) {
                removed.push(this.units[i]);
                this.units.splice(i, 1);
            }
        }
        this.players = this.players.filter(function (current) { return current.id !== player.id; });
        this.players.forEach(function (other) {
            removed.forEach(function (unit) { other.syncRemoveUnit(unit.id); });
            other.syncPlayerLeft(player.id);
        });

        // A practice painter does not keep the match locked after the last person leaves.
        if (this.state === 'playing' && !this.players.some(function (current) { return !current.isBot; })) {
            this.state = 'ended';
        }
    }

    onNewTower(player, x, y, type) {
        if (this.state !== 'playing') return;
        var cost = this.rules.TOWER_COSTS[type];
        if (typeof cost !== 'number') return;
        if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return;
        x = Math.round(x);
        y = Math.round(y);
        if (x < 0 || y < 0 || x >= this.rules.MAP_PIXELS || y >= this.rules.MAP_PIXELS) {
            player.rejectAction('That spot is off the map.');
            return;
        }
        if (!this.censusData.playerOwns(x, y, player.clrName)) {
            player.rejectAction('Build on your own paint.');
            return;
        }
        var spent = this.bank.trySpend(player, cost);
        if (!spent.ok) {
            player.rejectAction('Not enough money.');
            return;
        }

        var def = TOWERS[type];
        if (!def) return;
        var id = randomId();
        var unit = createTower(def.behavior, id, x, y, player, this.gameState);
        if (!unit) return;

        this.units.push(unit);
        this.players.forEach(function (other) { other.syncNewUnit(unit); });
        player.syncMoney(spent.amount, spent.rate);
    }

    onDestroyTower(id) {
        var index = this.units.map(function (unit) { return unit.id; }).indexOf(id);
        if (index >= 0) this.units.splice(index, 1);
    }

    // Free paint from the client would bypass the economy. Opening paint is server-granted.
    onManualSplatter() {}

    onUnitDestination(player, id, x, y) {
        if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return;
        var unit = this.units.find(function (candidate) { return candidate.id === id; });
        if (!unit || unit.ownerId !== player.id) return;
        unit.setDestination(x, y);
    }

    standings() {
        var counts = this.censusData.ownership();
        var total = this.censusData.districts.length;
        var connected = {};
        this.players.forEach(function (player) { connected[player.id] = true; });
        return this.roster.map(function (slot) {
            var districts = counts[slot.clrName] || 0;
            return {
                id: slot.id,
                name: slot.name,
                clrName: slot.clrName,
                clr: slot.hex,
                districts: districts,
                percent: (districts / total) * 100,
                connected: !!connected[slot.id],
                bot: !!slot.bot
            };
        });
    }

    broadcastStatus() {
        if (!this.startedAt) return;
        var timeLeftMs = Math.max(0, this.endsAt - Date.now());
        var payload = {
            event: 'matchStatus',
            timeLeftMs: timeLeftMs,
            durationMs: this.rules.MATCH_DURATION_MS,
            winPercent: this.rules.WIN_TERRITORY_PERCENT,
            standings: this.standings(),
            flagHeldMs: this.flagHeldMs || 0,
            flagHoldMs: this.campaignMap && this.campaignMap.flag ? this.campaignMap.flag.holdMs : 0
        };
        this.players.forEach(function (player) { player.syncMatchStatus(payload); });
    }

    endMatch(result) {
        if (this.state !== 'playing') return;
        this.state = 'ended';
        var payload = {
            event: 'matchEnd',
            reason: result.reason,
            draw: !!result.draw,
            winner: result.winner ? {
                id: result.winner.id,
                name: result.winner.name,
                clrName: result.winner.clrName,
                percent: result.winner.percent
            } : null,
            standings: result.standings,
            winPercent: this.rules.WIN_TERRITORY_PERCENT,
            won: !!result.won,
            campaign: !!result.campaign
        };
        this.players.forEach(function (player) { player.syncMatchEnd(payload); });
    }

    gameLoop() {
        if (this.state !== 'playing') return;

        this.censusData.holdElections();
        this.bank.updateBankAccounts(this.rules.TICK_MS / 1000);
        this.bank.transmitBankStatements();
        for (var b = 0; b < this.bots.length; b++) this.bots[b].tick();

        if (this.startedAt && this.campaignMap) {
            var map = this.campaignMap;
            if (map.objective === 'capture_flag' && map.flag) {
                var slot = this.rosterById[this.campaignYouId];
                var owned = !!(slot && this.censusData.playerOwns(map.flag.x, map.flag.y, slot.clrName));
                var stepped = stepFlagHold(this.flagHeldMs, owned, this.rules.TICK_MS, map.flag.holdMs);
                this.flagHeldMs = stepped.heldMs;
            }
            var youStanding = null;
            var rosterStandings = this.standings();
            for (var s = 0; s < rosterStandings.length; s++) {
                if (rosterStandings[s].id === this.campaignYouId) youStanding = rosterStandings[s];
            }
            var verdict = evaluateCampaign(map, {
                elapsedMs: Date.now() - this.startedAt,
                percent: youStanding ? youStanding.percent : 0,
                flagHeldMs: this.flagHeldMs
            });
            if (!verdict.pending) {
                this.endMatch({
                    over: true,
                    reason: verdict.reason,
                    draw: false,
                    winner: verdict.won ? youStanding : null,
                    standings: rosterStandings,
                    won: verdict.won,
                    campaign: true
                });
                return;
            }
        } else if (this.startedAt) {
            var elapsed = Date.now() - this.startedAt;
            var result = evaluateMatch(this.standings(), elapsed, this.rules);
            if (result.over) {
                this.endMatch(result);
                return;
            }
        }

        var schedule = [];
        var currentTime = Date.now();
        for (var i = 0; i < 5; i++) {
            schedule.push(this.generateScheduleItemEvents(currentTime + i * 50));
        }
        if (this.unitlessEvents.length) {
            schedule[0].push.apply(schedule[0], this.unitlessEvents);
            this.unitlessEvents = [];
        }
        this.players.forEach(function (player) { player.syncNewEvents(schedule); });

        this.statusTick += 1;
        if (this.startedAt && this.statusTick % 4 === 0) this.broadcastStatus();
    }

    generateScheduleItemEvents(time) {
        var events = [];
        var self = this;
        this.units.forEach(function (unit) {
            var produced = unit.generateEvents(time);
            if (self.campaignMap) {
                produced.forEach(function (event) {
                    if (!event || (event.type !== 'sprinkle' && event.type !== 'manualSplatter')) return;
                    var slot = self.rosterById[event.ownerId];
                    if (!slot) return;
                    claimDisc(self.censusData, slot.clrName, event.x, event.y, event.radius || 32, 48);
                });
            }
            events.push.apply(events, produced);
        });
        return events;
    }

    convertColorNameToColor(name) {
        var color = PaintColors.byName[name];
        return color ? color.hex : null;
    }
}

export { Game };

