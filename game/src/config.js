// Every tuning number, colour and name in one place. The map is a fixed logical grid;
// the renderer scales it to the window, so no rule depends on the screen size.
export const MAP = { width: 58, height: 28 };

// Regions sit in a 3x3 grid. Region r: column r%3, row floor(r/3).
// Each region is 18 wide, 8 high; a one-tile rock wall separates neighbours.
export const REGION = { width: 18, height: 8, cols: 3, rows: 3 };

/** Region names, in order, for the panel and the clue. */
export const REGION_NAMES = [
  'Trailhead', 'Pine Shelf', 'Goat Steps',
  'Wind Gap', 'Scree Field', 'Old Shrine Road',
  'The Hollow', 'Crag Teeth', 'Summit Pass',
];

/** Tile characters. */
export const TILE = {
  WALL: '#', FLOOR: '.', SCREE: ',', LOOSE: '^', LEDGE: '=',
  WIND: '~', ROCKFALL: 'X', DOOR: '+', ENTRANCE: 'E',
};

export const PLAYER = {
  maxHp: 24, maxStamina: 10, strike: 4, crit: 6, light: 6, darkLight: 3,
};

export const ENEMY = {
  charger: { char: 'C', name: 'crag-charger', hp: 6, bump: 2, charge: 3, sight: 5 },
  spitter: { char: 'S', name: 'spitter', hp: 5, bump: 1, spit: 2, sight: 5 },
  ambusher: { char: 'A', name: 'ambusher', hp: 5, bump: 3, sight: 2 },
  beast: { char: 'B', name: 'the Beast of the Pass', hp: 10, bump: 2, charge: 4, sight: 6 },
};

export const GEAR = {
  rope: { char: 'r', name: 'rope', blurb: 'Cross narrow ledges safely' },
  lantern: { char: 'l', name: 'lantern', blurb: 'Reveals ambushers; light +3' },
  crampons: { char: 'p', name: 'crampons', blurb: 'Loose rock cannot cut you' },
  charm: { char: 'h', name: 'sun-charm', blurb: 'Breaks the mountain curse' },
  flare: { char: 'f', name: 'flare', blurb: 'Scares nearby foes; press F' },
  food: { char: 'o', name: 'trail food', blurb: 'Restores 8 HP when eaten' },
};

export const PALETTE = {
  backdrop: '#0d0f14', panel: '#141821', panelEdge: '#2c3444',
  text: '#e8e4d8', muted: '#8b93a3', bright: '#ffd866',
  hp: '#e5534b', stamina: '#4fc3f7', quest: '#9fd67a',
  wall: '#5a6274', floor: '#3a4152', floorDim: '#2c3242',
  scree: '#b08d57', loose: '#c96a4a', ledge: '#7fb3d5', wind: '#6fc3c3',
  rockfall: '#e5534b', door: '#ffd866', entrance: '#9fd67a',
  player: '#ffd866', charger: '#ff8a5c', spitter: '#c792ea', ambusher: '#8b93a3',
  beast: '#ff4d6d', gear: '#7fe0a8', objective: '#ffd866', changed: '#ff6b6b',
};

export const FONT = 'ui-monospace, "Cascadia Mono", Menlo, Consolas, "Liberation Mono", monospace';
