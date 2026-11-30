class Utility {
    static rgbToHex(r, g, b) {
        return "#" + componentToHex(r) + componentToHex(g) + componentToHex(b);
    }

    static hexToRgb(hex) {
        // Expand shorthand form (e.g. "03F") to full form (e.g. "0033FF")
        var shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
        hex = hex.replace(shorthandRegex, function(m, r, g, b) {
            return r + r + g + g + b + b;
        });

        var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    }

    static getCookie(cname) {
        var name = cname + "=";
        var ca = document.cookie.split(';');
        for (var i = 0; i < ca.length; i++) {
            var c = ca[i];
            while (c.charAt(0) == ' ') c = c.substring(1);
            if (c.indexOf(name) == 0) return c.substring(name.length, c.length);
        }
        return "";
    }
    static compareClr(a, b) {
        return a.r === b.r && a.g === b.g && a.b === b.b;
    }
};
Math.Rand = function( from, to ){
    return ( Math.random() * ( to - from + 1 ) + from ) | 0; //generate lookup table beforehand?
}

Math.getRandomArbitrary = function(min, max) {
    return Math.random() * (max - min) + min;
}

Math.rangeInt = function(min, max) {
    return Math.round(Math.random() * (max - min) + min);
}

Math.generateUUID = function() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        var r = crypto.getRandomValues(new Uint8Array(1))[0] % 16 | 0,
            v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

Math.TWOPI = Math.PI * 2;

function componentToHex(c) {
    var hex = c.toString(16);
    return hex.length == 1 ? "0" + hex : hex;
}

// Socket on this page's origin. http pages use ws; https pages (fly.dev) use wss.
function sameOriginWebSocket(path) {
    var loc = window.location;
    var protocol = (loc.protocol === 'https:') ? 'wss:' : 'ws:';
    return protocol + '//' + loc.host + path;
}
export { Utility, sameOriginWebSocket };
