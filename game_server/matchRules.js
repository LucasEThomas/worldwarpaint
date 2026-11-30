"use strict";

// Pure win check. standings: { id, name, clrName, districts, percent?, connected? }
function evaluateMatch(standings, elapsedMs, rules) {
    var total = rules.DISTRICT_COUNT || 4096;
    var list = (standings || []).map(function (s) {
        var districts = s.districts || 0;
        var percent = (typeof s.percent === 'number') ? s.percent : (districts / total) * 100;
        return {
            id: s.id,
            name: s.name,
            clrName: s.clrName,
            clr: s.clr,
            districts: districts,
            percent: percent,
            connected: s.connected !== false,
            bot: !!s.bot
        };
    });

    var ranked = list.slice().sort(function (a, b) {
        if (b.districts !== a.districts) return b.districts - a.districts;
        return String(a.name).localeCompare(String(b.name));
    });

    var top = ranked[0];
    var leaders = top ? ranked.filter(function (s) { return s.districts === top.districts && s.districts > 0; }) : [];
    var uniqueLeader = leaders.length === 1 ? leaders[0] : null;

    if (uniqueLeader && uniqueLeader.percent + 1e-9 >= rules.WIN_TERRITORY_PERCENT) {
        return { over: true, reason: 'domination', draw: false, winner: uniqueLeader, standings: ranked };
    }

    if (elapsedMs >= rules.MATCH_DURATION_MS) {
        if (uniqueLeader) {
            return { over: true, reason: 'time', draw: false, winner: uniqueLeader, standings: ranked };
        }
        return { over: true, reason: 'time', draw: true, winner: null, standings: ranked };
    }

    return { over: false, reason: null, draw: false, winner: null, standings: ranked };
}

module.exports = { evaluateMatch: evaluateMatch };
