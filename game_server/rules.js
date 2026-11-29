"use strict";

function num(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

function loadRules(env) {
    env = env || process.env;
    var duration = num(env.MATCH_DURATION_MS, 10 * 60 * 1000);
    if (duration < 1000) duration = 1000;
    if (duration > 60 * 60 * 1000) duration = 60 * 60 * 1000;

    var win = num(env.WIN_TERRITORY_PERCENT, 30);
    if (win < 1) win = 1;
    if (win > 100) win = 100;

    return {
        STARTING_MONEY: 100,
        TOWER_COSTS: {
            sprinklerTower: 45,
            sniperTower: 90,
            healerTower: 90
        },
        // First player to own this percent of the 64×64 district map wins.
        WIN_TERRITORY_PERCENT: win,
        // Otherwise the player with the most paint when the clock hits zero.
        MATCH_DURATION_MS: duration,
        // Alpha below this does not count as owning the district.
        MIN_CLAIM_LEVEL: 16,
        FULL_DISTRICT_LEVEL: 255,
        // Dollars per second for one fully painted district. Partial districts pay in proportion.
        INCOME_PER_DISTRICT_PER_SEC: 0.05,
        TICK_MS: 250,
        DISTRICT_COUNT: 4096,
        MAP_PIXELS: 2048,
        MAX_PLAYERS: 8
    };
}

module.exports = loadRules();
module.exports.loadRules = loadRules;
