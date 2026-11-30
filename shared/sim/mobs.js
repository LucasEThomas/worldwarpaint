// Mob hooks are not spawned in the live multiplayer match.
// A campaign wave calls the hook named by MOBS[id].behavior.

const hooks = {
    'spread-wrong-color': function (mob) {
        return { type: 'paint', mobId: mob.id, color: mob.color || 'red' };
    },
    'eat-paint': function (mob) {
        return { type: 'clear', mobId: mob.id };
    },
    'attack-towers': function (mob) {
        return { type: 'attack', mobId: mob.id, damage: mob.damage || 5 };
    }
};

export function mobIntent(mob) {
    if (!mob || !hooks[mob.behavior]) return null;
    return hooks[mob.behavior](mob);
}

export function mobHookNames() {
    return Object.keys(hooks);
}
