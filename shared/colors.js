// Paint palette shared by the lobby, the game client, and both servers.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    } else {
        root.PaintColors = api;
    }
})(typeof self !== 'undefined' ? self : this, function () {
    var COLORS = [
        { name: 'blue', hex: '#4186EF', r: 65, g: 134, b: 239 },
        { name: 'teal', hex: '#57C5B8', r: 87, g: 197, b: 184 },
        { name: 'white', hex: '#ECE0F2', r: 236, g: 224, b: 242 },
        { name: 'yellow', hex: '#ECC82F', r: 236, g: 200, b: 47 },
        { name: 'orange', hex: '#F28B31', r: 242, g: 139, b: 49 },
        { name: 'red', hex: '#EB4D4D', r: 235, g: 77, b: 77 },
        { name: 'magenta', hex: '#EC53AC', r: 236, g: 83, b: 172 },
        { name: 'violet', hex: '#9950B4', r: 153, g: 80, b: 180 }
    ];

    var byName = {};
    COLORS.forEach(function (color) {
        byName[color.name] = color;
    });

    // Max per-channel distance that still counts as a palette color.
    // Census readback can be a step or two off the exact sprite color.
    var CHANNEL_TOLERANCE = 16;

    function colorName(r, g, b) {
        if (typeof r !== 'number' || typeof g !== 'number' || typeof b !== 'number') return null;
        var best = null;
        var bestDist = CHANNEL_TOLERANCE + 1;
        for (var i = 0; i < COLORS.length; i++) {
            var color = COLORS[i];
            var dist = Math.max(Math.abs(r - color.r), Math.abs(g - color.g), Math.abs(b - color.b));
            if (dist < bestDist) {
                bestDist = dist;
                best = color.name;
            }
        }
        return best;
    }

    function firstFree(usedNames) {
        var used = usedNames || [];
        for (var i = 0; i < COLORS.length; i++) {
            if (used.indexOf(COLORS[i].name) === -1) return COLORS[i].name;
        }
        return null;
    }

    return {
        COLORS: COLORS,
        byName: byName,
        colorName: colorName,
        firstFree: firstFree,
        CHANNEL_TOLERANCE: CHANNEL_TOLERANCE
    };
});
