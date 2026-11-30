import { game } from './state.js';
import { towerList } from '../../shared/sim/content.js';

export const abilities = towerList().map(function (tower) {
    return {
        name: tower.label,
        label: tower.label,
        blurb: tower.blurb,
        towerId: tower.id,
        cost: 0,
        image: tower.button,
        usageCallback: undefined,
        onClickOptions: {
            cost: tower.cost,
            imageName: tower.cursor,
            alpha: 0.6,
            inIsoUnitsGroup: true,
            snap: tower.snap,
            mustColorMatch: true,
            onClickCallback: function (x, y) {
                game.gameServer.createTower(x, y, tower.id, game.player.id);
            }
        }
    };
});
