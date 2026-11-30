import { game } from './state.js';
class EventManager {
    constructor() {
        this.eventQueue = [];
    }
    queueEvents(events) {
        if (!events || !events.length) return;
        var count = Math.min(events.length, 5);
        for (var i = 0; i < count; i++) {
            var slot = events[i];
            if (!slot) continue;
            slot.scheduledTime = Date.now() + i * 50;
            this.eventQueue.push(slot);
        }
    }

    update() {
        // Catch up if the tab was in the background. Dropping the queue used to
        // throw away paint that the server had already decided on.
        var budget = this.eventQueue.length > 10 ? 200 : 8;
        var processed = 0;
        while (this.eventQueue.length && this.eventQueue[0].scheduledTime <= Date.now() && processed < budget) {
            this.applySlot(this.eventQueue.shift());
            processed += 1;
        }
    }

    applySlot(slot) {
        if (!slot || typeof slot.forEach !== 'function') return;
        slot.forEach(function (nEvent) {
            if (!nEvent) return;
            if (nEvent.unitId) {
                var unit = game.units.units.find(function (tower) { return tower.id === nEvent.unitId; });
                if (unit) unit.processEvent(nEvent);
            } else if (nEvent.type === 'manualSplatter') {
                var clr = game.players.getClr(nEvent.ownerId);
                game.gameBoardLayer.stageSplatter(nEvent.x, nEvent.y, nEvent.radius, clr, nEvent.inputIndex);
            }
        });
    }
}
export { EventManager };
