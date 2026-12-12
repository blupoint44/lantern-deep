// levels.js — the eight descents of Lantern Deep, smallest first.
// Each spec feeds generateMaze(); par time is derived from the solution
// length at runtime, so tuning size/features here is all a level needs.

export const LEVELS = [
  {
    name: 'The Garden Gate', seed: 1201, w: 11, h: 9, loops: 4,
    doors: 0, coins: 8, gems: 1, traps: 0, oils: 1, patrols: 0,
    intro: 'Reach the glowing EXIT. WASD / arrows, or click a tile to walk there.',
  },
  {
    name: 'Amber Lock', seed: 2207, w: 13, h: 11, loops: 6,
    doors: 1, coins: 10, gems: 1, traps: 2, oils: 2, patrols: 0,
    intro: 'A locked door bars the way. The amber key hides in a dead end.',
  },
  {
    name: 'Wraith Hollow', seed: 3313, w: 15, h: 11, loops: 8,
    doors: 1, coins: 12, gems: 2, traps: 3, oils: 2, patrols: 1,
    intro: 'A wraith patrols these halls. Touch costs a heart — give it room.',
  },
  {
    name: 'Twin Seals', seed: 4421, w: 17, h: 13, loops: 10,
    doors: 2, coins: 14, gems: 2, traps: 4, oils: 3, patrols: 1,
    intro: 'Two seals, two keys. Watch your lantern oil — wrong turns burn it.',
  },
  {
    name: 'The Spike Gallery', seed: 5531, w: 19, h: 13, loops: 12,
    doors: 2, coins: 16, gems: 2, traps: 7, oils: 3, patrols: 2,
    intro: 'Spike plates guard the obvious route. Sometimes the long way is faster.',
  },
  {
    name: 'Drowned Vaults', seed: 6643, w: 21, h: 15, loops: 14,
    doors: 2, coins: 18, gems: 3, traps: 6, oils: 4, patrols: 2,
    intro: 'Bigger halls, hungrier dark. Gems wait in the far corners.',
  },
  {
    name: 'The Wraith Court', seed: 7757, w: 25, h: 17, loops: 18,
    doors: 3, coins: 22, gems: 3, traps: 8, oils: 4, patrols: 3,
    intro: 'Three seals and the court is awake. Keep moving, keep the light lit.',
  },
  {
    name: 'Heart of the Deep', seed: 8861, w: 29, h: 19, loops: 22,
    doors: 3, coins: 26, gems: 4, traps: 10, oils: 5, patrols: 4,
    intro: 'The last descent. Everything you have learned, all at once.',
  },
];

// Scoring knobs, kept together so balance tweaks are one edit.
export const SCORE = {
  coin: 50,
  gem: 250,
  key: 100,
  door: 150,
  finishBase: 500,
  perHeartLeft: 200,
  parBonusMax: 1000, // scaled by how far under par time you finish
  trapTimePenalty: 3, // seconds added to the clock
};
