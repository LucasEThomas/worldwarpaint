"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const CensusData = require('../shared/sim/CensusData.js').CensusData;
const { evaluateMatch } = require('../shared/sim/matchRules.js');
require('../shared/sim/Utility.js');

describe('territory scores', function () {
    it('does not corrupt totals when the previous color is empty or the new color is unknown', function () {
        var census = new CensusData();
        census.registerElectionResults('blue', 80, 0);
        assert.equal(census.totalColorScores.blue, 80);
        assert.equal(Object.prototype.hasOwnProperty.call(census.totalColorScores, ''), false);

        census.registerElectionResults('red', 30, 4);
        assert.equal(census.totalColorScores.red, 30);
        assert.equal(census.totalColorScores.blue, 80);

        census.registerElectionResults(undefined, 50, 0);
        assert.equal(census.districts[0].clr, '');
        assert.equal(census.totalColorScores.blue, 0);
        assert.equal(Number.isFinite(census.totalColorScores.red), true);

        census.registerElectionResults('none', 10, 4);
        assert.equal(census.districts[4].clr, '');
        assert.equal(census.totalColorScores.red, 0);
    });

    it('moves a district from one color to another and answers ownership', function () {
        var census = new CensusData();
        census.registerElectionResults('yellow', 40, 2);
        census.registerElectionResults('orange', 15, 2);
        assert.equal(census.totalColorScores.yellow, 0);
        assert.equal(census.totalColorScores.orange, 15);

        census.claimRect('teal', 8, 10, 8, 10, 200);
        assert.equal(census.playerOwns(8 * 32 + 4, 8 * 32 + 4, 'teal'), true);
        assert.equal(census.playerOwns(0, 0, 'teal'), false);
        assert.equal(census.playerOwns(NaN, 0, 'teal'), false);
        assert.ok(census.ownership().teal >= 9);
    });
});

describe('win check', function () {
    var rules = {
        DISTRICT_COUNT: 100,
        WIN_TERRITORY_PERCENT: 30,
        MATCH_DURATION_MS: 1000
    };

    function standing(name, districts) {
        return { id: name, name: name, clrName: name, districts: districts, connected: true };
    }

    it('ends when one player reaches the map percent', function () {
        var result = evaluateMatch([standing('Ada', 30), standing('Bea', 10)], 100, rules);
        assert.equal(result.over, true);
        assert.equal(result.reason, 'domination');
        assert.equal(result.winner.name, 'Ada');
    });

    it('waits out a tie at the threshold, then picks a leader or declares a draw', function () {
        var tied = evaluateMatch([standing('Ada', 40), standing('Bea', 40)], 100, rules);
        assert.equal(tied.over, false);

        var early = evaluateMatch([standing('Ada', 20), standing('Bea', 10)], 500, rules);
        assert.equal(early.over, false);

        var timed = evaluateMatch([standing('Ada', 20), standing('Bea', 10)], 1000, rules);
        assert.equal(timed.over, true);
        assert.equal(timed.reason, 'time');
        assert.equal(timed.winner.name, 'Ada');

        var draw = evaluateMatch([standing('Ada', 12), standing('Bea', 12)], 1000, rules);
        assert.equal(draw.over, true);
        assert.equal(draw.draw, true);
        assert.equal(draw.winner, null);
    });
});

describe('distance', function () {
    it('uses multiplication, not XOR', function () {
        assert.equal(Math.calcDistance(0, 0, 3, 4), 5);
    });
});
