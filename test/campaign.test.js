"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const {
    evaluateCampaign,
    stepFlagHold,
    claimDisc,
    settleRun,
    mapUnlocked,
    normalizeSave,
    campaignHintText,
    campaignMaps
} = require('../shared/sim/campaign.js');
const Game = require('../shared/sim/Game.js').Game;
const CensusData = require('../shared/sim/CensusData.js').CensusData;

describe('campaign objectives', function () {
    var drip = campaignMaps()[0];
    var flag = campaignMaps()[2];

    it('wins a percent map only when the goal is reached before the clock', function () {
        assert.equal(evaluateCampaign(drip, { elapsedMs: 1000, percent: 2.4 }).pending, true);
        var win = evaluateCampaign(drip, { elapsedMs: 10000, percent: 3 });
        assert.equal(win.won, true);
        assert.equal(win.reason, 'percent_before_time');
        var late = evaluateCampaign(drip, { elapsedMs: drip.durationMs, percent: 3 });
        assert.equal(late.won, false);
        assert.equal(late.reason, 'time');
        var short = evaluateCampaign(drip, { elapsedMs: drip.durationMs, percent: 2.9 });
        assert.equal(short.won, false);
    });

    it('holds a flag only while it stays painted, then wins', function () {
        var first = stepFlagHold(0, true, 250, 8000);
        assert.equal(first.heldMs, 250);
        assert.equal(first.won, false);
        var dropped = stepFlagHold(5000, false, 250, 8000);
        assert.equal(dropped.heldMs, 0);
        var done = stepFlagHold(7750, true, 250, 8000);
        assert.equal(done.won, true);
        var early = evaluateCampaign(flag, { elapsedMs: 1000, flagHeldMs: 1000 });
        assert.equal(early.pending, true);
        var victory = evaluateCampaign(flag, { elapsedMs: 9000, flagHeldMs: 8000 });
        assert.equal(victory.won, true);
        assert.equal(victory.reason, 'capture_flag');
        var timeout = evaluateCampaign(flag, { elapsedMs: flag.durationMs, flagHeldMs: 2000 });
        assert.equal(timeout.won, false);
    });

    it('banks pigment, and only a win clears the map or unlocks Stamp', function () {
        var blank = normalizeSave({ pigment: 'nope', cleared: { drip: 1 }, unlocks: null });
        assert.equal(blank.pigment, 0);
        assert.equal(blank.cleared.drip, true);

        var lost = settleRun(blank, drip, false);
        assert.equal(lost.pigment, 2);
        assert.equal(lost.save.cleared.drip, true);
        assert.equal(lost.save.pigment, 2);
        assert.deepEqual(lost.unlocks, []);

        var won = settleRun(emptyish(), drip, true);
        assert.equal(won.save.cleared.drip, true);
        assert.equal(won.save.pigment, 10);
        assert.equal(mapUnlocked(won.save, 'patio'), true);
        assert.equal(mapUnlocked(won.save, 'flag'), false);

        var flagged = settleRun(won.save, flag, true);
        assert.deepEqual(flagged.unlocks, ['stamp']);
        assert.equal(flagged.save.unlocks.stamp, true);
        var again = settleRun(flagged.save, flag, true);
        assert.deepEqual(again.unlocks, []);
    });

    it('lets a sprinkle claim new ground without erasing the opening puddle', function () {
        var census = new CensusData();
        census.claimRect('blue', 18, 18, 21, 21, 200);
        var before = census.districts[18 + 21 * 64].lvl;
        var gained = claimDisc(census, 'blue', 576 + 180, 672, 30, 48);
        assert.ok(gained >= 1);
        assert.equal(census.playerOwns(576 + 180, 672, 'blue'), true);
        assert.equal(census.districts[18 + 21 * 64].lvl, before);
        assert.equal(claimDisc(census, 'nope', 100, 100, 30, 48), 0);
    });

    it('teaches the first map until a tower is down', function () {
        assert.match(campaignHintText(drip, 0), /Sprinkler/);
        assert.match(campaignHintText(drip, 1), /3%/);
        assert.equal(campaignHintText(campaignMaps()[1], 0).indexOf('practice painter') !== -1, true);
    });

    it('can run a campaign map with no practice painter', function () {
        var game = new Game();
        try {
            var started = game.begin([{
                id: 'ada',
                name: 'Ada',
                clrName: 'blue',
                spawn: drip.spawn
            }], {
                practiceBot: false,
                campaignMap: drip,
                youId: 'ada',
                rules: {
                    WIN_TERRITORY_PERCENT: drip.goalPercent,
                    MATCH_DURATION_MS: drip.durationMs,
                    OBJECTIVE: drip.objective
                }
            });
            assert.equal(started.players.length, 1);
            assert.equal(started.players[0].spawn.x, drip.spawn.x);
            assert.equal(game.rules.OBJECTIVE, 'percent_before_time');
            assert.equal(game.rules.WIN_TERRITORY_PERCENT, 3);
            assert.notEqual(game.rules, require('../shared/sim/rules.js').rules);
        } finally {
            game.dispose();
        }
    });
});

function emptyish() {
    return normalizeSave(null);
}
