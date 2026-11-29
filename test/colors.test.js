"use strict";
const assert = require('node:assert/strict');
const { describe, it } = require('node:test');
const PaintColors = require('../shared/colors.js');

describe('palette color names', function () {
    it('names exact palette colors', function () {
        assert.equal(PaintColors.colorName(65, 134, 239), 'blue');
        assert.equal(PaintColors.colorName(235, 77, 77), 'red');
        assert.equal(PaintColors.colorName(236, 224, 242), 'white');
        assert.equal(PaintColors.colorName(153, 80, 180), 'violet');
    });

    it('snaps a near miss and returns null for empty or missing samples', function () {
        assert.equal(PaintColors.colorName(70, 134, 239), 'blue');
        assert.equal(PaintColors.colorName(0, 0, 0), null);
        assert.equal(PaintColors.colorName(undefined, 10, 10), null);
    });

    it('hands out distinct colors', function () {
        assert.equal(PaintColors.firstFree(['blue']), 'teal');
        assert.equal(PaintColors.firstFree(PaintColors.COLORS.map(function (c) { return c.name; })), null);
    });
});
