import { game } from '../state.js';
import { Unit } from './unit.js';
import { towerClasses } from '../towerClasses.js';
class UnitsManager {
    constructor(onUnitKilled) {
        this.onUnitKilled;
        this.units = [];
        this.group = game.add.group();
    }
    newTower(x, y, id, ownerId, type, onKill) {
        let towerType = towerClasses.find((a) => a.name === type);
        let newUnit = new Unit(towerType.name, id, x, y, towerType.spriteName, ownerId, towerType.maxHealth, towerType.processEvent, (id) => this.destroyUnit(id), towerType.animations);
        this.units.push(newUnit);
    }
    destroyUnit(id) {
        let killIndex = this.units.map((u) => u.id).indexOf(id);
        if (killIndex < 0) return;
        this.units.splice(killIndex, 1);
        if (this.onUnitKilled) {
            this.onUnitKilled(id);
        }
    }
    // Drop a unit the server already removed, without telling the server again.
    forgetUnit(id) {
        let killIndex = this.units.map((u) => u.id).indexOf(id);
        if (killIndex < 0) return;
        let unit = this.units[killIndex];
        this.units.splice(killIndex, 1);
        if (unit.sprite) unit.sprite.destroy();
    }
    update() {
        game.iso.simpleSort(this.group);
    }
}
export { UnitsManager };
