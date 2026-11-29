class moneyManager {
    constructor() {
        this.amount = 0;
        this.rate = 0;

        var text = this.text = game.add.text(game.camera.width - 16, 16, '$0');
        text.anchor.setTo(1, 0);
        text.fixedToCamera = true;
        text.font = 'Arial';
        text.fontSize = 18;
        text.fill = '#ffffff';
        text.align = 'right';
        text.stroke = '#000000';
        text.strokeThickness = 3;
    }
    update() {
        if (!this.text) return;
        var rate = (typeof this.rate === 'number' && isFinite(this.rate)) ? this.rate : 0;
        this.text.text = '$' + Math.floor(this.amount) + '   +$' + rate.toFixed(1) + '/s';
    }
}
