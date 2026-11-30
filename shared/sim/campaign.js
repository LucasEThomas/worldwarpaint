import { CAMPAIGN_MAPS } from './content.js';

export var SAVE_VERSION = 1;

export function campaignMaps() {
    return CAMPAIGN_MAPS;
}

export function campaignMap(id) {
    for (var i = 0; i < CAMPAIGN_MAPS.length; i++) {
        if (CAMPAIGN_MAPS[i].id === id) return CAMPAIGN_MAPS[i];
    }
    return null;
}

export function emptySave() {
    return { v: SAVE_VERSION, pigment: 0, cleared: {}, unlocks: {}, skills: {} };
}

export function normalizeSave(raw) {
    var save = emptySave();
    if (!raw || typeof raw !== 'object') return save;
    var pigment = Number(raw.pigment);
    save.pigment = Number.isFinite(pigment) && pigment > 0 ? Math.floor(pigment) : 0;
    if (raw.cleared && typeof raw.cleared === 'object') {
        Object.keys(raw.cleared).forEach(function (id) {
            if (raw.cleared[id]) save.cleared[id] = true;
        });
    }
    if (raw.unlocks && typeof raw.unlocks === 'object') {
        Object.keys(raw.unlocks).forEach(function (id) {
            if (raw.unlocks[id]) save.unlocks[id] = true;
        });
    }
    if (raw.skills && typeof raw.skills === 'object') save.skills = raw.skills;
    return save;
}

export function mapUnlocked(save, mapId) {
    var index = -1;
    for (var i = 0; i < CAMPAIGN_MAPS.length; i++) {
        if (CAMPAIGN_MAPS[i].id === mapId) index = i;
    }
    if (index <= 0) return index === 0;
    return !!(save && save.cleared && save.cleared[CAMPAIGN_MAPS[index - 1].id]);
}

export function stepFlagHold(heldMs, owned, dt, requiredMs) {
    var next = owned ? (heldMs || 0) + dt : 0;
    if (next < 0) next = 0;
    return { heldMs: next, won: next >= requiredMs };
}

export function evaluateCampaign(map, snapshot) {
    var elapsed = snapshot && snapshot.elapsedMs ? snapshot.elapsedMs : 0;
    if (!map) return { pending: true, won: false, reason: null };
    if (map.objective === 'percent_before_time') {
        var pct = snapshot && snapshot.percent ? snapshot.percent : 0;
        if (pct + 1e-9 >= map.goalPercent && elapsed < map.durationMs) {
            return { pending: false, won: true, reason: 'percent_before_time' };
        }
        if (elapsed >= map.durationMs) return { pending: false, won: false, reason: 'time' };
        return { pending: true, won: false, reason: null };
    }
    if (map.objective === 'capture_flag') {
        var held = snapshot && snapshot.flagHeldMs ? snapshot.flagHeldMs : 0;
        var need = map.flag ? map.flag.holdMs : 0;
        if (need > 0 && held >= need) return { pending: false, won: true, reason: 'capture_flag' };
        if (elapsed >= map.durationMs) return { pending: false, won: false, reason: 'time' };
        return { pending: true, won: false, reason: null };
    }
    return { pending: true, won: false, reason: null };
}

// The campaign runs the same sim in the browser. Sprinkle coordinates are
// already decided here; the GPU census is only a readback of that paint, and
// a missed readback must not freeze a map at the opening puddle.
export function claimDisc(census, clrName, x, y, radius, level) {
    if (!census || typeof census.isKnownColor !== 'function' || !census.isKnownColor(clrName)) return 0;
    var paint = level || 48;
    var reach = radius || 32;
    var minX = Math.floor((x - reach) / 32);
    var maxX = Math.floor((x + reach) / 32);
    var minY = Math.floor((y - reach) / 32);
    var maxY = Math.floor((y + reach) / 32);
    var gained = 0;
    for (var dy = minY; dy <= maxY; dy++) {
        for (var dx = minX; dx <= maxX; dx++) {
            if (dx < 0 || dy < 0 || dx > 63 || dy > 63) continue;
            var cx = dx * 32 + 16;
            var cy = dy * 32 + 16;
            var ddx = cx - x;
            var ddy = cy - y;
            if (ddx * ddx + ddy * ddy > reach * reach) continue;
            var index = dx + dy * 64;
            var district = census.districts[index];
            if (district.clr === clrName && district.lvl >= 16) continue;
            census.setDistrict(index, clrName, paint);
            gained += 1;
        }
    }
    return gained;
}

export function campaignHintText(map, towersPlaced) {
    if (!map || !map.hints) return '';
    if ((towersPlaced || 0) < 1) return map.hints.place || map.blurb || '';
    return map.hints.grow || map.blurb || '';
}

// Returns a new save. A win records the clear and any tower unlocks.
// A loss only banks the smaller consolation.
export function settleRun(save, map, won) {
    var next = normalizeSave(save);
    var grant = won ? (map.reward || {}) : (map.consolation || {});
    var pigment = Number(grant.pigment) || 0;
    next.pigment += pigment;
    var unlocks = [];
    if (won) {
        next.cleared[map.id] = true;
        (grant.unlocks || []).forEach(function (id) {
            if (!next.unlocks[id]) unlocks.push(id);
            next.unlocks[id] = true;
        });
    }
    return { save: next, pigment: pigment, unlocks: unlocks, won: !!won };
}
