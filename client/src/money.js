import { game } from './state.js';
class moneyManager {
    constructor() {
        this.amount = 0;
        this.rate = 0;

        var text = this.text = game.add.text(16, 16, '$0');
        text.anchor.setTo(0, 0);
        text.fixedToCamera = true;
        text.font = 'Arial';
        text.fontWeight = 'bold';
        text.fontSize = 16;
        text.fill = '#f2d48a';
        text.align = 'left';
        text.stroke = '#000000';
        text.strokeThickness = 3;
    }
    update() {
        if (!this.text) return;
        var rate = (typeof this.rate === 'number' && isFinite(this.rate)) ? this.rate : 0;
        this.text.text = '$' + Math.floor(this.amount) + '    +$' + rate.toFixed(1) + '/s';
    }
}
export { moneyManager };
