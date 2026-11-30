"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const { TOWERS, OBJECTIVES, MOBS, MAPS } = require('../shared/sim/content.js');
const { towerHookNames, createTower } = require('../shared/sim/towers/createTower.js');
const { mobHookNames, mobIntent } = require('../shared/sim/mobs.js');
const { rules, describeMatch } = require('../shared/sim/rules.js');

describe('content catalog', function () {
    it('gives every tower a cost and a behavior hook', function () {
        var hooks = towerHookNames();
        Object.keys(TOWERS).forEach(function (id) {
            var tower = TOWERS[id];
            assert.equal(tower.id, id);
            assert.equal(typeof tower.cost, 'number');
            assert.ok(hooks.indexOf(tower.behavior) !== -1, tower.behavior);
            assert.equal(rules.TOWER_COSTS[id], tower.cost);
        });
    });

    it('points the live match at known objectives and spawns', function () {
        var board = MAPS.multiplayer;
        assert.ok(OBJECTIVES[board.objective]);
        assert.ok(OBJECTIVES[board.fallback]);
        assert.equal(rules.OBJECTIVE, 'percent_before_time');
        assert.equal(rules.OBJECTIVE_FALLBACK, 'most_paint');
        assert.equal(rules.SPAWNS.length, board.spawns.length);
        assert.equal(rules.SPAWNS[0].x, 576);
        var described = describeMatch(rules);
        assert.equal(described.primary.id, 'percent_before_time');
        assert.equal(described.fallback.id, 'most_paint');
    });

    it('gives every mob a behavior hook that names what it will do', function () {
        var hooks = mobHookNames();
        Object.keys(MOBS).forEach(function (id) {
            var mob = MOBS[id];
            assert.ok(hooks.indexOf(mob.behavior) !== -1, mob.behavior);
            var intent = mobIntent({ id: mob.id, behavior: mob.behavior, color: 'red', damage: 4 });
            assert.equal(typeof intent.type, 'string');
        });
        assert.equal(mobIntent({ behavior: 'nope' }), null);
    });

    it('builds a sprinkler from the catalog hook and lets it paint', function () {
        var state = { censusData: { subscribeToDistrict: function () {} } };
        var owner = { id: 'ada', clr: { r: 1, g: 2, b: 3 }, clrName: 'blue' };
        var unit = createTower(TOWERS.sprinklerTower.behavior, 't1', 400, 400, owner, state);
        assert.equal(unit.type, 'sprinklerTower');
        var events = unit.generateEvents(Date.now() + 1000);
        assert.equal(events.some(function (event) { return event && event.type === 'sprinkle'; }), true);
        assert.equal(createTower('missing', 't2', 0, 0, owner, state), null);
    });
});
