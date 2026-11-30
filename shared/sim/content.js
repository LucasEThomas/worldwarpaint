// One catalog for the live match and the campaign that will sit on top of it.
// A new tower is a record here plus a behavior hook in towers/createTower.js.
// A new mob is a record here plus a hook in mobs.js. Maps point at objective ids.

export const TOWERS = {
    sprinklerTower: {
        id: 'sprinklerTower',
        label: 'Sprinkler',
        blurb: 'sprays your paint across the map',
        cost: 45,
        behavior: 'sprinkler',
        button: 'blueButton1',
        cursor: 'tower',
        snap: 32
    },
    sniperTower: {
        id: 'sniperTower',
        label: 'Sniper',
        blurb: 'shoots enemy towers',
        cost: 90,
        behavior: 'sniper',
        button: 'blueButton2',
        cursor: 'tower',
        snap: 32
    },
    healerTower: {
        id: 'healerTower',
        label: 'Healer',
        blurb: 'repairs your towers',
        cost: 90,
        behavior: 'healer',
        button: 'blueButton3',
        cursor: 'tower',
        snap: 32
    }
};

export const OBJECTIVES = {
    percent_before_time: {
        id: 'percent_before_time',
        description: 'Own this percent of the map before the clock ends.'
    },
    most_paint: {
        id: 'most_paint',
        description: 'Hold the most paint when the clock ends.'
    },
    capture_flag: {
        id: 'capture_flag',
        description: 'Paint the flag and hold it.'
    }
};

export const MOBS = {
    smudge: {
        id: 'smudge',
        label: 'Smudge',
        behavior: 'spread-wrong-color',
        description: 'Walks around laying the wrong color.'
    },
    slug: {
        id: 'slug',
        label: 'Vacuum slug',
        behavior: 'eat-paint',
        description: 'Eats paint and leaves bare ground.'
    },
    pigeon: {
        id: 'pigeon',
        label: 'Pigeon',
        behavior: 'attack-towers',
        description: 'Pecks a tower until it drops.'
    }
};

// The live multiplayer board. Campaign maps are added beside this, not instead of it.
export const MAPS = {
    multiplayer: {
        id: 'multiplayer',
        pixels: 2048,
        districts: 64,
        objective: 'percent_before_time',
        fallback: 'most_paint',
        winPercent: 30,
        durationMs: 10 * 60 * 1000,
        startingMoney: 100,
        spawns: [
            { x: 576, y: 672 },
            { x: 1400, y: 700 },
            { x: 700, y: 1400 },
            { x: 1500, y: 1350 },
            { x: 1000, y: 1000 },
            { x: 420, y: 1100 },
            { x: 1680, y: 900 },
            { x: 1100, y: 420 }
        ]
    }
};

export function towerList() {
    return Object.keys(TOWERS).map(function (id) { return TOWERS[id]; });
}
