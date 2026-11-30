var TOWER_LABELS = {
    'new sprinkler tower': 'Sprinkler',
    'new sniper tower': 'Sniper',
    'new healer tower': 'Healer'
};

var TOWER_BLURBS = {
    'new sprinkler tower': 'sprays your paint across the map',
    'new sniper tower': 'shoots enemy towers',
    'new healer tower': 'repairs your towers'
};

class GameInputs {
    constructor(abilities) {
        this.buttons = [];
        this.labels = [];
        this.costs = [];
        this.abilities = abilities;
        this.abilityCursor = null;
        this.selectedAbility = null;
        this.previewOk = null;
        this.previewAt = 0;
        this.drag = null;

        this.MAP_SCROLL_SPEED = 16;
        this.keys = game.input.keyboard.createCursorKeys();
        this.keys.W = game.input.keyboard.addKey(Phaser.Keyboard.W);
        this.keys.S = game.input.keyboard.addKey(Phaser.Keyboard.S);
        this.keys.A = game.input.keyboard.addKey(Phaser.Keyboard.A);
        this.keys.D = game.input.keyboard.addKey(Phaser.Keyboard.D);

        this.keys.shift = game.input.keyboard.addKey(Phaser.Keyboard.SHIFT);
        this.keys.esc = game.input.keyboard.addKey(Phaser.Keyboard.ESC);

        game.canvas.oncontextmenu = this.rightMouseUp;

        var self = this;
        abilities.forEach(function (ability) {
            var button = game.add.sprite(36, 150, ability.image);
            button.fixedToCamera = true;
            button.anchor.setTo(0.5, 0.5);
            button.inputEnabled = true;
            button.input.useHandCursor = true;
            button.events.onInputDown.add(function () { self.useAbility(ability); });
            button.events.onInputOver.add(function () { game.hoverAbility = ability; });
            button.events.onInputOut.add(function () {
                if (game.hoverAbility === ability) game.hoverAbility = null;
            });
            self.buttons.push(button);

            var name = game.add.text(68, 136, TOWER_LABELS[ability.name] || ability.name, {
                font: 'bold 14px Arial',
                fill: '#ffffff',
                stroke: '#000000',
                strokeThickness: 3
            });
            name.anchor.setTo(0, 0.5);
            name.fixedToCamera = true;
            self.labels.push(name);

            var cost = (ability.onClickOptions && ability.onClickOptions.cost) || 0;
            var price = game.add.text(68, 156, '$' + cost, {
                font: 'bold 16px Arial',
                fill: '#f2d48a',
                stroke: '#000000',
                strokeThickness: 3
            });
            price.anchor.setTo(0, 0.5);
            price.fixedToCamera = true;
            self.costs.push(price);
        });
        this.layout(120);
    }
    layout(buttonY) {
        var self = this;
        this.buttons.forEach(function (button, index) {
            var y = buttonY + index * 68;
            button.cameraOffset.setTo(36, y);
            self.labels[index].cameraOffset.setTo(68, y - 10);
            self.costs[index].cameraOffset.setTo(68, y + 10);
            var ability = self.abilities[index];
            var cost = (ability.onClickOptions && ability.onClickOptions.cost) || 0;
            self.costs[index].text = '$' + cost;
            var affordable = !game.money || cost <= game.money.amount;
            window.__towerButtons = window.__towerButtons || [];
            window.__towerButtons[index] = {
                x: button.cameraOffset.x - 24,
                y: y - 24,
                w: 48,
                h: 48
            };
            var selected = self.selectedAbility === ability;
            button.alpha = selected ? 1 : (affordable ? 0.92 : 0.45);
            self.labels[index].alpha = selected ? 1 : 0.9;
        });
        window.__towerBar = { x: 8, y: buttonY - 28, w: 150, h: this.buttons.length * 68 };
    }
    pointerWorld() {
        var pointer = game.input.activePointer;
        return { x: pointer.worldX, y: pointer.worldY };
    }
    clearCursor() {
        if (this.abilityCursor) {
            this.abilityCursor.destroy();
            this.abilityCursor = null;
        }
        this.selectedAbility = null;
        this.previewOk = null;
    }
    useAbility(ability) {
        if (game.matchOver) return;
        if (this.abilityCursor) {
            this.abilityCursor.destroy();
            this.abilityCursor = null;
        }
        var options = ability.onClickOptions;
        if (!options) return;
        var cost = options.cost || 0;
        if (game.money && cost > game.money.amount) {
            showNotice('You need $' + cost + ' for a ' + (TOWER_LABELS[ability.name] || 'tower') + '.');
            playCue('bad');
        }
        if (ability.usageCallback) ability.usageCallback();
        this.abilityCursor = game.add.isoSprite(0, 0, 0, options.imageName, 0, game.units.group);
        this.abilityCursor.inputEnabled = false;
        this.abilityCursor.anchor.setTo(0.5, options.inIsoUnitsGroup ? 0.84 : 0.5);
        this.abilityCursor.alpha = 0.85;
        this.abilityCursor.onClickOptions = options;
        this.selectedAbility = ability;
        this.previewOk = null;
        this.previewAt = 0;
        this.layout(this.buttonY || 120);
    }
    spotIsLegal(options) {
        if (!options) return false;
        if (options.cost > game.money.amount) return false;
        if (!options.mustColorMatch) return true;
        if (!game.gameBoardLayer || !game.player) return false;
        try {
            return game.gameBoardLayer.gameBoardGraphics.colorMatch(
                this.abilityCursor.isoX,
                this.abilityCursor.isoY,
                game.player.clr
            );
        } catch (err) {
            return false;
        }
    }
    mouseUp() {
        if (game.matchOver) return;
        if (this.drag && this.drag.moved) return;
        if (!this.abilityCursor) return;
        var options = this.abilityCursor.onClickOptions;
        var label = this.selectedAbility ? (TOWER_LABELS[this.selectedAbility.name] || 'Tower') : 'Tower';
        if (!(options.cost <= game.money.amount)) {
            showNotice('Not enough money for a ' + label + '.');
            playCue('bad');
            return;
        }
        if (options.mustColorMatch && !this.spotIsLegal(options)) {
            showNotice('Build on your own paint.');
            playCue('bad');
            return;
        }
        var isoX = this.abilityCursor.isoX;
        var isoY = this.abilityCursor.isoY;
        options.onClickCallback(isoX, isoY);
        playCue('ok');
        flashPlacement(label);
        if (!this.keys.shift.isDown) this.clearCursor();
        this.layout(this.buttonY || 120);
    }
    rightMouseUp(e) {
        e.preventDefault();
        if (game.player.type === 'champion' || game.player.type === 'archer')
            game.gameServer.moveHero(game.input.worldX, game.input.worldY);
    }
    refreshPreview() {
        if (!this.abilityCursor) return;
        try {
            var ok = this.spotIsLegal(this.abilityCursor.onClickOptions);
            this.previewOk = ok;
            this.abilityCursor.tint = ok ? 0x9dffb0 : 0xff5a5a;
            this.abilityCursor.alpha = ok ? 0.9 : 0.45;
        } catch (err) {
            this.previewOk = null;
        }
    }
    panFromPointer(pointer) {
        if (this.abilityCursor || game.matchOver) {
            this.drag = null;
            return;
        }
        var onBar = window.__towerBar &&
            pointer.x >= window.__towerBar.x &&
            pointer.x <= window.__towerBar.x + window.__towerBar.w &&
            pointer.y >= window.__towerBar.y &&
            pointer.y <= window.__towerBar.y + window.__towerBar.h;
        if (pointer.isDown) {
            if (!this.drag && !onBar) {
                this.drag = {
                    x: pointer.x,
                    y: pointer.y,
                    cx: game.camera.x,
                    cy: game.camera.y,
                    moved: false
                };
            }
            if (!this.drag) return;
            var dx = this.drag.x - pointer.x;
            var dy = this.drag.y - pointer.y;
            if (Math.abs(dx) + Math.abs(dy) > 12) this.drag.moved = true;
            if (!this.drag.moved) return;
            var maxX = Math.max(0, game.world.width - game.camera.width);
            var maxY = Math.max(0, game.world.height - game.camera.height);
            game.camera.x = Math.max(0, Math.min(maxX, this.drag.cx + dx));
            game.camera.y = Math.max(0, Math.min(maxY, this.drag.cy + dy));
        } else {
            this.drag = null;
        }
    }
    update() {
        if (game.matchOver) return;
        if (this.keys.up.isDown || this.keys.W.isDown)
            game.camera.y -= this.MAP_SCROLL_SPEED;
        if (this.keys.down.isDown || this.keys.S.isDown)
            game.camera.y += this.MAP_SCROLL_SPEED;
        if (this.keys.left.isDown || this.keys.A.isDown)
            game.camera.x -= this.MAP_SCROLL_SPEED;
        if (this.keys.right.isDown || this.keys.D.isDown)
            game.camera.x += this.MAP_SCROLL_SPEED;

        if (this.keys.esc.isDown) this.clearCursor();

        var pointer = game.input.activePointer;
        this.panFromPointer(pointer);

        if (this.abilityCursor) {
            var point = game.iso.unproject(this.pointerWorld());
            var snap = this.abilityCursor.onClickOptions.snap;
            this.abilityCursor.isoX = snap + point.x - (point.x % snap);
            this.abilityCursor.isoY = snap + point.y - (point.y % snap);
            var now = Date.now();
            if (now - this.previewAt > 80) {
                this.previewAt = now;
                this.refreshPreview();
            }
        }
    }
}
