/* Skylark — world, route and palette definitions */
(function () {
  'use strict';

  const THEMES = {
    dawn: {
      name: 'dawn',
      sky: [[0, '#12263f'], [0.24, '#294970'], [0.46, '#647f9f'], [0.63, '#c18d9d'], [0.78, '#efa987'], [0.9, '#f9c995'], [1, '#fde3b6']],
      haze: '#ffd7a0',
      sun: { x: 0.66, elev: 0.17, r: 46, color: '#fff4d4', glow: '#ffbf85', kind: 'sun' },
      stars: false,
      cloud: { lit: '#ffe4c6', shade: '#8e809a', count: [6, 6, 3] },
      mountains: ['#b98a9a', '#7f6f8f', '#4c577b'],
      ridgeLight: 'rgba(255,214,172,0.32)',
      ground: ['#64726a', '#2e4749', '#11272f'],
      rim: 'rgba(255,205,154,0.62)',
      contour: 'rgba(6,18,25,0.2)',
      tree: ['#163239', '#23474a'],
      treeLight: 'rgba(255,198,148,0.2)',
      water: ['#c08c8c', '#3a6376', '#112b3e'],
      glints: '255,219,180',
      foam: 'rgba(255,233,210,0.55)',
      accent: '#ffa27a',
      accentDeep: '#d96548',
      hub: '#e9dbc0',
      houseWall: '#f0e3c9',
      wallShade: '#b7a48d',
      roof: '#cf6b52',
      roofShade: '#9a4738',
      windowDay: '#365264',
      windowLit: '#ffd586',
      hangar: '#dbcfba',
      hangarRoof: '#8d7770',
      stripe: '#e8785c',
      lighthouse: '#f6ebd5',
      lamp: '#fff3cd',
      glow: '#ffd18f',
      boatHull: '#1b3a4a',
      boatSail: '#f7e7cc',
      boatTrim: '#e07a5c',
      lights: false,
      rain: false,
      fog: 'rgba(255,190,145,0.06)'
    },
    storm: {
      name: 'storm',
      sky: [[0, '#16222c'], [0.3, '#2d3e4a'], [0.55, '#50636c'], [0.76, '#7b8c90'], [0.9, '#a7afa7'], [1, '#c8c1a9']],
      haze: '#dad3ba',
      sun: { x: 0.63, elev: 0.075, r: 64, color: '#e9e2c7', glow: '#d0d3c2', kind: 'glow' },
      stars: false,
      cloud: { lit: '#b2bfc4', shade: '#2c3b46', count: [8, 10, 4] },
      mountains: ['#738387', '#4d6067', '#2c4249'],
      ridgeLight: 'rgba(222,228,216,0.22)',
      ground: ['#52655d', '#274041', '#102526'],
      rim: 'rgba(208,219,202,0.36)',
      contour: 'rgba(3,12,16,0.26)',
      tree: ['#11292b', '#1c3a3a'],
      treeLight: 'rgba(210,220,200,0.12)',
      water: ['#8c9893', '#3c5a62', '#112d3a'],
      glints: '215,225,217',
      foam: 'rgba(223,233,226,0.44)',
      accent: '#ffd36e',
      accentDeep: '#bd862d',
      hub: '#d7d2c3',
      houseWall: '#cbc5b5',
      wallShade: '#8d8f87',
      roof: '#9a5a48',
      roofShade: '#663b34',
      windowDay: '#2f454e',
      windowLit: '#ffd67a',
      hangar: '#a0a7a3',
      hangarRoof: '#58676b',
      stripe: '#d9b25e',
      lighthouse: '#e7e1d0',
      lamp: '#ffe9a8',
      glow: '#ffd97a',
      boatHull: '#1b2e35',
      boatSail: '#d6d2c2',
      boatTrim: '#d0a24e',
      lights: true,
      rain: true,
      fog: 'rgba(188,198,192,0.08)'
    },
    night: {
      name: 'night',
      sky: [[0, '#030812'], [0.3, '#07162c'], [0.58, '#0d2541'], [0.8, '#183a57'], [1, '#2b4f68']],
      haze: '#3d627c',
      sun: { x: 0.7, elev: 0.32, r: 34, color: '#fbf3d7', glow: '#a7c8e6', kind: 'moon' },
      stars: true,
      cloud: { lit: '#819cb7', shade: '#122742', count: [5, 5, 2] },
      mountains: ['#1d3852', '#132b42', '#0a1c2e'],
      ridgeLight: 'rgba(170,205,230,0.34)',
      ground: ['#1d3e52', '#0d2638', '#061622'],
      rim: 'rgba(168,205,229,0.42)',
      contour: 'rgba(0,0,0,0.3)',
      tree: ['#071825', '#0d2635'],
      treeLight: 'rgba(140,190,220,0.16)',
      water: ['#1f4863', '#102e47', '#05182a'],
      glints: '206,226,240',
      foam: 'rgba(180,215,235,0.3)',
      accent: '#ffd17a',
      accentDeep: '#c28a3a',
      hub: '#c9c6bd',
      houseWall: '#7e8a94',
      wallShade: '#4a5b68',
      roof: '#4b3b45',
      roofShade: '#2b2531',
      windowDay: '#122535',
      windowLit: '#ffd486',
      hangar: '#6f808b',
      hangarRoof: '#263c4e',
      stripe: '#e6b45a',
      lighthouse: '#dbd9cd',
      lamp: '#fff0bd',
      glow: '#ffd480',
      boatHull: '#0c1e2b',
      boatSail: '#9aa7b0',
      boatTrim: '#d8aa58',
      lights: true,
      rain: false,
      fog: 'rgba(28,58,86,0.08)'
    }
  };

  const ROUTES = [
    {
      id: 'first-light',
      number: '01',
      name: 'First Light',
      tagline: 'The Coastal Mail',
      theme: 'dawn',
      weather: 'Dawn · Clear',
      difficulty: 'Gentle',
      diff: 1,
      parTime: 95,
      blurb: 'Lift the morning post out of Halcyon and follow the pink coast down to the old fishing strip. Five sky marks, one soft landing.',
      start: { mode: 'air', x: 360, y: 156, theta: 0, v: 52, throttle: 0.58 },
      attract: { x: 2330, y: 182 },
      wind: 0,
      gust: 0,
      turbulence: 0.08,
      seed: 11,
      profile: [
        [0, 34], [180, 38], [380, 32], [560, 48], [760, 74], [980, 108], [1180, 142], [1340, 126],
        [1480, 96], [1650, 62], [1850, 44], [2020, 18], [2160, -10], [2380, -8], [2560, 6],
        [2700, 34], [2860, 52], [3040, 40], [3220, 30], [3400, 20], [3560, 14], [3660, 12],
        [3820, 12], [4500, 12], [4620, 18], [4780, 38], [4960, 72], [5140, 102], [5320, 88], [5500, 112]
      ],
      runways: [
        { x1: 3820, x2: 4520, y: 12, name: 'Halcyon Strip', landing: true, code: '27' }
      ],
      gates: [
        { x: 760, y: 164, r: 27 },
        { x: 1340, y: 212, r: 27 },
        { x: 1960, y: 144, r: 27 },
        { x: 2580, y: 112, r: 27 },
        { x: 3260, y: 66, r: 28 }
      ],
      features: [
        { type: 'village', x: 540, count: 5, spread: 62, seed: 4 },
        { type: 'mast', x: 1240, h: 25 },
        { type: 'lighthouse', x: 2775, h: 36 },
        { type: 'windmill', x: 3412 },
        { type: 'barn', x: 3472 },
        { type: 'tower', x: 3740 },
        { type: 'windsock', x: 4442 },
        { type: 'hangar', x: 4588, label: 'HALCYON' }
      ],
      boats: [
        { x: 2270, s: 1.0, sail: true },
        { x: 2485, s: 0.82, sail: true }
      ],
      balloons: [
        { x: 2225, y: 214, s: 1.15, colors: ['#f08a67', '#f8e4bd', '#315a6c'] }
      ],
      birds: [
        { x: 2040, y: 152, count: 5, seed: 1 },
        { x: 3320, y: 170, count: 4, seed: 2 }
      ],
      trees: { from: 40, to: 5500, density: 0.78, seed: 101 }
    },
    {
      id: 'storm-front',
      number: '02',
      name: 'Storm Front',
      tagline: 'The Express',
      theme: 'storm',
      weather: 'Rain · Squalls',
      difficulty: 'Bold',
      diff: 2,
      parTime: 128,
      blurb: 'A squall line is rolling up the coast and the evening dispatch will not wait. Open the throttle, climb through the rain, and trust your instruments into Port Alba.',
      start: { mode: 'ground', x: 356, y: 18, theta: 0, v: 0, throttle: 0 },
      attract: { x: 3040, y: 190 },
      wind: -3.2,
      gust: 1.6,
      turbulence: 0.55,
      seed: 23,
      profile: [
        [0, 22], [160, 24], [260, 18], [280, 18], [880, 18], [980, 20], [1140, 32], [1300, 54],
        [1480, 96], [1620, 142], [1740, 96], [1880, 50], [2040, 26], [2200, 4], [2340, -12],
        [2520, -14], [2700, -8], [2860, 12], [2980, 52], [3100, 96], [3220, 74], [3360, 44],
        [3520, 28], [3700, 16], [3880, 20], [4050, 40], [4240, 34], [4400, 24], [4560, 20],
        [4720, 14], [4860, 14], [5480, 14], [5620, 22], [5800, 46], [6000, 70], [6200, 58], [6400, 82]
      ],
      runways: [
        { x1: 280, x2: 880, y: 18, name: 'Halcyon Field', landing: false, code: '09' },
        { x1: 4860, x2: 5480, y: 14, name: 'Port Alba', landing: true, code: '27' }
      ],
      gates: [
        { x: 1480, y: 128, r: 28 },
        { x: 2140, y: 100, r: 28 },
        { x: 2860, y: 98, r: 28 },
        { x: 3500, y: 122, r: 28 },
        { x: 4200, y: 74, r: 28 }
      ],
      features: [
        { type: 'tower', x: 198 },
        { type: 'hangar', x: 938, label: 'HALCYON' },
        { type: 'village', x: 1160, count: 4, spread: 52, seed: 9 },
        { type: 'mast', x: 1632, h: 23 },
        { type: 'lighthouse', x: 2972, h: 35 },
        { type: 'village', x: 3680, count: 4, spread: 48, seed: 14 },
        { type: 'windsock', x: 5408 },
        { type: 'tower', x: 4742 },
        { type: 'hangar', x: 5552, label: 'PORT ALBA' }
      ],
      boats: [
        { x: 2430, s: 1.0, sail: false },
        { x: 2620, s: 0.82, sail: false }
      ],
      balloons: [],
      birds: [],
      trees: { from: 30, to: 6400, density: 0.82, seed: 202 }
    },
    {
      id: 'after-hours',
      number: '03',
      name: 'After Hours',
      tagline: 'The Night Mail',
      theme: 'night',
      weather: 'Night · Clear',
      difficulty: 'Steady',
      diff: 2,
      parTime: 98,
      blurb: 'The coast is all lanterns and moon-glitter after dark. Follow the beacon around the headland and drop the night mail onto Beacon Point.',
      start: { mode: 'air', x: 356, y: 160, theta: 0, v: 51, throttle: 0.58 },
      attract: { x: 2270, y: 178 },
      wind: 1.1,
      gust: 0.8,
      turbulence: 0.18,
      seed: 37,
      profile: [
        [0, 28], [200, 34], [420, 52], [640, 74], [860, 92], [1000, 72], [1180, 48], [1340, 34],
        [1500, 20], [1660, -6], [1860, -10], [2060, -4], [2220, 14], [2380, 40], [2520, 58],
        [2660, 36], [2820, 28], [3000, 34], [3180, 46], [3340, 34], [3500, 24], [3680, 18],
        [3840, 18], [4020, 24], [4200, 34], [4380, 24], [4520, 18], [4580, 18], [5220, 18],
        [5360, 28], [5500, 50], [5700, 80]
      ],
      runways: [
        { x1: 4580, x2: 5220, y: 18, name: 'Beacon Point', landing: true, code: '27' }
      ],
      gates: [
        { x: 760, y: 162, r: 27 },
        { x: 1400, y: 136, r: 27 },
        { x: 2040, y: 116, r: 27 },
        { x: 2700, y: 116, r: 27 },
        { x: 3780, y: 102, r: 28 }
      ],
      features: [
        { type: 'village', x: 690, count: 5, spread: 58, seed: 21 },
        { type: 'mast', x: 1008, h: 25 },
        { type: 'village', x: 1510, count: 4, spread: 42, seed: 22 },
        { type: 'lighthouse', x: 2870, h: 38 },
        { type: 'village', x: 3370, count: 5, spread: 64, seed: 25 },
        { type: 'windmill', x: 3488 },
        { type: 'tower', x: 4512 },
        { type: 'windsock', x: 5144 },
        { type: 'hangar', x: 5282, label: 'BEACON' }
      ],
      boats: [
        { x: 1830, s: 0.95, sail: true },
        { x: 2010, s: 0.76, sail: true }
      ],
      balloons: [],
      birds: [],
      fireflies: true,
      trees: { from: 40, to: 5700, density: 0.74, seed: 303 }
    }
  ];

  window.SKYLARK_DATA = { THEMES, ROUTES };
})();
