import { TOWERS, MAPS, OBJECTIVES } from './content.js';

function num(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function towerCosts() {
    var costs = {};
    Object.keys(TOWERS).forEach(function (id) {
        costs[id] = TOWERS[id].cost;
    });
    return costs;
}

export function loadRules(env) {
    var source = env || ((typeof process !== 'undefined' && process.env) ? process.env : {});
    var board = MAPS.multiplayer;
    var duration = num(source.MATCH_DURATION_MS, board.durationMs);
    if (duration < 1000) duration = 1000;
    if (duration > 60 * 60 * 1000) duration = 60 * 60 * 1000;

    var win = num(source.WIN_TERRITORY_PERCENT, board.winPercent);
    if (win < 1) win = 1;
    if (win > 100) win = 100;

    return {
        STARTING_MONEY: board.startingMoney,
        TOWER_COSTS: towerCosts(),
        WIN_TERRITORY_PERCENT: win,
        MATCH_DURATION_MS: duration,
        MIN_CLAIM_LEVEL: 16,
        FULL_DISTRICT_LEVEL: 255,
        INCOME_PER_DISTRICT_PER_SEC: 0.05,
        TICK_MS: 250,
        DISTRICT_COUNT: board.districts * board.districts,
        MAP_PIXELS: board.pixels,
        MAX_PLAYERS: 8,
        SPAWNS: board.spawns,
        OBJECTIVE: board.objective,
        OBJECTIVE_FALLBACK: board.fallback
    };
}

export function describeMatch(ruleSet) {
    var ruleset = ruleSet || rules;
    return {
        primary: OBJECTIVES[ruleset.OBJECTIVE],
        fallback: OBJECTIVES[ruleset.OBJECTIVE_FALLBACK],
        winPercent: ruleset.WIN_TERRITORY_PERCENT,
        durationMs: ruleset.MATCH_DURATION_MS
    };
}

export const rules = loadRules();
rules.loadRules = loadRules;
