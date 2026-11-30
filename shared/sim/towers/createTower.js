import { SprinklerTower } from '../units/SprinklerTower.js';
import { SniperTower } from '../units/SniperTower.js';
import { HealerTower } from '../units/HealerTower.js';

// Behavior hooks. The catalog in content.js names which hook a tower uses.
const hooks = {
    sprinkler: function (id, x, y, owner, gameState) {
        return new SprinklerTower(id, x, y, owner, gameState);
    },
    sniper: function (id, x, y, owner, gameState) {
        return new SniperTower(id, x, y, owner, gameState);
    },
    healer: function (id, x, y, owner, gameState) {
        return new HealerTower(id, x, y, owner, gameState);
    }
};

export function createTower(behavior, id, x, y, owner, gameState) {
    var hook = hooks[behavior];
    if (!hook) return null;
    return hook(id, x, y, owner, gameState);
}

export function towerHookNames() {
    return Object.keys(hooks);
}
