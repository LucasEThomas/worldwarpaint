// Live binding. Importers see the Phaser game after bootPaint assigns it.
export let game = null;

export function setGame(next) {
    game = next;
    globalThis.game = next;
}
