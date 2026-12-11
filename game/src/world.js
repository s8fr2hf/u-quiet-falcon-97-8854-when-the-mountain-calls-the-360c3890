// The pass itself: nine connected regions, the quest's objective, the gear, the foes,
// and the turn. No drawing and no browser in here: step() takes one player action,
// runs the enemies, and reports what happened through the log.
import { ENEMY, GEAR, MAP, PLAYER, REGION, REGION_NAMES, TILE } from './config.js';
import { createRandom, randChance, randInt, randPick, randShuffle } from './random.js';
import { questForSeed } from './quest.js';
import { adjacentEnemy, dist, enemyAt, enemyTurn, playerStrike, resolveChoice } from './combat.js';

function regionOrigin(r) {
  const col = r % REGION.cols;
  const row = Math.floor(r / REGION.cols);
  return { x: 1 + col * (REGION.width + 1), y: 1 + row * (REGION.height + 1) };
}

export function regionAt(x, y) {
  if (x < 1 || x > MAP.width - 2 || y < 1 || y > MAP.height - 2) return 0;
  const col = x < 1 + REGION.width ? 0 : x < 1 + 2 * REGION.width + 1 ? 1 : 2;
  const row = y < 1 + REGION.height ? 0 : y < 1 + 2 * REGION.height + 1 ? 1 : 2;
  return row * REGION.cols + col;
}

function randomFloorTile(random, tiles, region, avoid) {
  const o = regionOrigin(region);
  for (let tries = 0; tries < 60; tries += 1) {
    const x = o.x + randInt(random, 0, REGION.width - 1);
    const y = o.y + randInt(random, 0, REGION.height - 1);
    if (tiles[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
    return { x, y };
  }
  return { x: o.x + 2, y: o.y + 2 };
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const tiles = [];
  for (let y = 0; y < MAP.height; y += 1) {
    tiles.push(new Array(MAP.width).fill(TILE.WALL));
  }
  // Carve the nine regions out of the rock.
  for (let r = 0; r < 9; r += 1) {
    const o = regionOrigin(r);
    for (let y = o.y; y < o.y + REGION.height; y += 1) {
      for (let x = o.x; x < o.x + REGION.width; x += 1) tiles[y][x] = TILE.FLOOR;
    }
  }
  // Doors between neighbours: one gate per shared wall.
  const doors = [];
  for (let r = 0; r < 9; r += 1) {
    const o = regionOrigin(r);
    const col = r % REGION.cols;
    const row = Math.floor(r / REGION.cols);
    if (col < REGION.cols - 1) {
      const x = o.x + REGION.width;
      const y = o.y + randInt(random, 1, REGION.height - 2);
      tiles[y][x] = TILE.DOOR;
      doors.push({ x, y, r1: r, r2: r + 1 });
    }
    if (row < REGION.rows - 1) {
      const x = o.x + randInt(random, 1, REGION.width - 2);
      const y = o.y + REGION.height;
      tiles[y][x] = TILE.DOOR;
      doors.push({ x, y, r1: r, r2: r + REGION.cols });
    }
  }

  const quest = questForSeed(random);
  const target = quest.targetRegion;
  const entrance = { x: 3, y: 4 };
  tiles[entrance.y][entrance.x] = TILE.ENTRANCE;

  // Terrain: each region gets its own hazards, so every crossing feels different.
  const taken = [entrance];
  for (let r = 0; r < 9; r += 1) {
    const o = regionOrigin(r);
    const rocks = randInt(random, 2, 5);
    for (let i = 0; i < rocks; i += 1) {
      const p = randomFloorTile(random, tiles, r, taken);
      tiles[p.y][p.x] = TILE.WALL;
    }
    const patches = [
      { ch: TILE.SCREE, odds: 0.6 },
      { ch: TILE.LOOSE, odds: 0.55 },
      { ch: TILE.WIND, odds: 0.45 },
    ];
    for (const patch of patches) {
      if (!randChance(random, patch.odds)) continue;
      const px = o.x + randInt(random, 0, REGION.width - 4);
      const py = o.y + randInt(random, 0, REGION.height - 3);
      for (let y = py; y < py + 2; y += 1) {
        for (let x = px; x < px + 3; x += 1) {
          if (tiles[y][x] === TILE.FLOOR) tiles[y][x] = patch.ch;
        }
      }
    }
  }
  // The relic rests on a narrow ledge shelf: rope makes it safe, nerve makes it costly.
  if (quest.type === 'relic') {
    const o = regionOrigin(target);
    const shelfY = o.y + randInt(random, 2, REGION.height - 3);
    for (let x = o.x + 3; x < o.x + REGION.width - 3; x += 1) {
      if (tiles[shelfY][x] === TILE.FLOOR) tiles[shelfY][x] = TILE.LEDGE;
    }
  }
  // The beast dens in loose rock; the curse's shrine waits in the dark.
  const darkRegions = new Set();
  if (quest.type === 'curse') darkRegions.add(target);
  if (quest.type === 'beast') {
    const o = regionOrigin(target);
    const px = o.x + randInt(random, 1, REGION.width - 5);
    const py = o.y + randInt(random, 1, REGION.height - 4);
    for (let y = py; y < py + 3; y += 1) {
      for (let x = px; x < px + 4; x += 1) {
        if (tiles[y][x] === TILE.FLOOR) tiles[y][x] = TILE.LOOSE;
      }
    }
  }

  // Gear: the pass gives you what the quest demands, always before the target region.
  const items = [];
  function placeGear(kind, region) {
    const p = randomFloorTile(random, tiles, region, taken);
    items.push({ kind, x: p.x, y: p.y });
    taken.push(p);
  }
  placeGear('rope', randInt(random, 1, 2));
  placeGear('lantern', randInt(random, 2, 3));
  placeGear('crampons', randInt(random, 2, 4));
  placeGear('charm', randInt(random, 3, 4));
  placeGear('flare', 1);
  placeGear('flare', 4);
  for (const region of [0, 1, 2, 4, 5, 7]) placeGear('food', region);

  // The objective.
  const objective = { char: quest.objectiveChar, name: quest.objectiveName, x: 0, y: 0, taken: false };
  if (quest.type === 'beast') {
    const p = randomFloorTile(random, tiles, target, taken);
    objective.x = p.x;
    objective.y = p.y;
  } else {
    const p = randomFloorTile(random, tiles, target, taken);
    objective.x = p.x;
    objective.y = p.y;
    if (quest.type === 'relic') tiles[p.y][p.x] = TILE.LEDGE;
    taken.push(p);
  }

  // Foes: one or two per region near the trailhead, two or three deeper in.
  const enemies = [];
  for (let r = 1; r < 9; r += 1) {
    const count = r < 4 ? randInt(random, 1, 2) : randInt(random, 2, 3);
    for (let i = 0; i < count; i += 1) {
      const kinds = r < 3 ? ['charger', 'spitter'] : ['charger', 'spitter', 'ambusher', 'ambusher'];
      const kind = randPick(random, kinds);
      const p = randomFloorTile(random, tiles, r, taken);
      enemies.push({
        kind, name: ENEMY[kind].name, char: ENEMY[kind].char,
        x: p.x, y: p.y, hp: ENEMY[kind].hp, maxHp: ENEMY[kind].hp,
        stunned: 0, flee: 0, cool: 0, winded: 0, charging: false, revealed: false,
      });
      taken.push(p);
    }
  }
  if (quest.type === 'beast') {
    enemies.push({
      kind: 'beast', name: quest.objectiveName.replace(/^the /, ''), char: 'B',
      x: objective.x, y: objective.y, hp: ENEMY.beast.hp, maxHp: ENEMY.beast.hp,
      stunned: 0, flee: 0, cool: 0, winded: 0, charging: false, revealed: true,
    });
  }

  const state = {
    seed, tiles, doors, quest, objective, darkRegions,
    player: {
      x: entrance.x, y: entrance.y, hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      stamina: PLAYER.maxStamina, maxStamina: PLAYER.maxStamina,
      gear: new Set(), flares: 0, kills: 0,
    },
    enemies, items, entrance,
    turn: 0, region: 0, visited: new Set([0]),
    questDone: false, changed: false, changeNotes: [],
    log: [`Seed ${seed}. ${quest.name}.`, 'The mountain is waiting.'],
    over: false, won: false, outcome: '',
    luring: false, sneaking: false,
    stats: { damageDealt: 0, damageTaken: 0 },
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 6) state.log.shift();
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP.width || y >= MAP.height) return TILE.WALL;
    return tiles[y][x];
  }

  function walkable(x, y, forEnemy) {
    const t = tileAt(x, y);
    if (t === TILE.WALL || t === TILE.ROCKFALL) return false;
    return true;
  }

  function isWindBetween(ax, ay, bx, by) {
    const dx = Math.sign(bx - ax);
    const dy = Math.sign(by - ay);
    if (dx !== 0 && dy !== 0 && Math.abs(bx - ax) !== Math.abs(by - ay)) return false;
    let x = ax + dx;
    let y = ay + dy;
    while (x !== bx || y !== by) {
      if (tileAt(x, y) === TILE.WIND) return true;
      x += dx;
      y += dy;
    }
    return false;
  }

  const api = { walkable, tileAt, isWindBetween, log };

  function itemAt(x, y) {
    return state.items.find((it) => it.x === x && it.y === y) || null;
  }

  function triggerReturnChange() {
    state.changed = true;
    const notes = [];
    // Rockfall seals two gates — never both gates of one region, so the pass stays open.
    const counts = new Map();
    for (const d of doors) {
      counts.set(d.r1, (counts.get(d.r1) ?? 0) + 1);
      counts.set(d.r2, (counts.get(d.r2) ?? 0) + 1);
    }
    let sealed = 0;
    for (const d of randShuffle(random, doors)) {
      if (sealed >= 2) break;
      if ((counts.get(d.r1) ?? 0) < 2 || (counts.get(d.r2) ?? 0) < 2) continue;
      tiles[d.y][d.x] = TILE.ROCKFALL;
      counts.set(d.r1, counts.get(d.r1) - 1);
      counts.set(d.r2, counts.get(d.r2) - 1);
      notes.push(`Rockfall seals the gate between ${REGION_NAMES[d.r1]} and ${REGION_NAMES[d.r2]}`);
      sealed += 1;
    }
    // Something stirs in the regions behind you.
    for (let i = 0; i < 2; i += 1) {
      const r = randInt(random, 1, Math.max(1, target));
      const kind = randPick(random, ['charger', 'spitter', 'ambusher']);
      const p = randomFloorTile(random, tiles, r, []);
      enemies.push({
        kind, name: ENEMY[kind].name, char: ENEMY[kind].char,
        x: p.x, y: p.y, hp: ENEMY[kind].hp, maxHp: ENEMY[kind].hp,
        stunned: 0, flee: 0, cool: 0, winded: 0, charging: false, revealed: false,
      });
      notes.push(`A ${ENEMY[kind].name} stirs in ${REGION_NAMES[r]}`);
    }
    state.changeNotes = notes;
    log('THE PASS HAS CHANGED — rockfall seals the old road!');
  }

  function completeQuest() {
    state.questDone = true;
    log(state.quest.doneText);
    triggerReturnChange();
  }

  function checkObjective() {
    const p = state.player;
    if (state.questDone || state.over) return;
    if (p.x !== objective.x || p.y !== objective.y) return;
    if (quest.type === 'relic') {
      objective.taken = true;
      completeQuest();
    } else if (quest.type === 'curse') {
      if (!p.gear.has('lantern')) {
        log(quest.gateText);
        return;
      }
      if (!p.gear.has('charm')) {
        log('The curse resists — you need a sun-charm to break it.');
        return;
      }
      objective.taken = true;
      completeQuest();
    }
    // The beast's objective completes when the beast dies (see checkBeast).
  }

  function checkBeast() {
    if (quest.type !== 'beast' || state.questDone) return;
    if (!enemies.some((e) => e.kind === 'beast')) completeQuest();
  }

  function terrainEffects(nx, ny) {
    const p = state.player;
    const t = tileAt(nx, ny);
    if (t === TILE.LEDGE && !p.gear.has('rope')) {
      p.hp -= 2;
      state.stats.damageTaken += 2;
      log(`You slip on the narrow ledge! (-2 HP) ${quest.gateText}`);
    } else if (t === TILE.LOOSE && !p.gear.has('crampons')) {
      p.hp -= 1;
      state.stats.damageTaken += 1;
      log('Loose rock shifts underfoot. (-1 HP)');
    }
  }

  function takeItem() {
    const p = state.player;
    const it = itemAt(p.x, p.y);
    if (!it) {
      log('Nothing here to take.');
      return;
    }
    state.items.splice(state.items.indexOf(it), 1);
    if (it.kind === 'food') {
      p.hp = Math.min(p.maxHp, p.hp + 8);
      log('You eat the trail food. (+8 HP)');
    } else if (it.kind === 'flare') {
      p.flares += 1;
      log('You pocket a flare.');
    } else {
      p.gear.add(it.kind);
      log(`You take the ${GEAR[it.kind].name}. ${GEAR[it.kind].blurb}.`);
    }
  }

  function useFlare() {
    const p = state.player;
    if (p.flares <= 0) {
      log('No flares left.');
      return;
    }
    p.flares -= 1;
    let scared = 0;
    for (const e of state.enemies) {
      if (dist(e.x, e.y, p.x, p.y) <= 3) {
        e.flee = 2;
        scared += 1;
      }
    }
    log(`The flare hisses red — ${scared} foe(s) scatter.`);
  }

  /** One player turn. `action` is {type:'move',dx,dy} | wait | pickup | flare | rest | choice. */
  function step(action) {
    if (state.over) return;
    const p = state.player;
    if (action.type === 'choice') {
      const result = resolveChoice(state, api, action.choice);
      if (result === 'blocked') return;
      if (result === 'sneak') {
        state.turn += 1;
        p.stamina = Math.min(p.maxStamina, p.stamina + 1);
        state.sneaking = false;
        return; // The foes never saw you: no enemy turn.
      }
      if (result === 'lure') {
        state.turn += 1;
        enemyTurn(state, api, true);
        state.luring = false;
      } else {
        state.turn += 1;
        enemyTurn(state, api, false);
      }
    } else {
      state.turn += 1;
      if (action.type === 'move') {
        const nx = p.x + action.dx;
        const ny = p.y + action.dy;
        const foe = enemyAt(state, nx, ny);
        if (foe) {
          playerStrike(state, api, foe);
          checkBeast();
        } else if (walkable(nx, ny, false)) {
          p.x = nx;
          p.y = ny;
          terrainEffects(nx, ny);
          checkObjective();
          const it = itemAt(nx, ny);
          if (it) log(`Here lies ${it.kind === 'food' ? 'trail food' : `a ${GEAR[it.kind].name}`}. Press G to take it.`);
        } else {
          const t = tileAt(nx, ny);
          if (t === TILE.ROCKFALL) log('Rockfall blocks the way. The pass has changed — find another road.');
          else log('Rock. No way through.');
        }
      } else if (action.type === 'pickup') {
        takeItem();
        checkObjective();
      } else if (action.type === 'flare') {
        useFlare();
      } else if (action.type === 'rest') {
        p.stamina = p.maxStamina;
        p.hp = Math.min(p.maxHp, p.hp + 3);
        log('You catch your breath. (+3 HP, stamina restored)');
      }
      // wait: nothing.
      enemyTurn(state, api, false);
    }
    p.stamina = Math.min(p.maxStamina, p.stamina + 1);
    state.region = regionAt(p.x, p.y);
    state.visited.add(state.region);
    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      state.won = false;
      const regionName = REGION_NAMES[state.region];
      state.outcome = `You died in ${regionName} (region ${state.region + 1} of 9), on turn ${state.turn}. The mountain keeps its silence.`;
      log('You fall. The pass goes quiet.');
      return;
    }
    if (state.questDone && state.region === 0 && p.x === entrance.x && p.y === entrance.y) {
      state.over = true;
      state.won = true;
      state.outcome = `You came down out of the pass alive — ${quest.name}, done — on turn ${state.turn}. The mountain lets you go.`;
    }
  }

  /** Breadth-first path over tiles the player can walk, as a list of steps.
   * `avoid(x, y)` optionally rules tiles out (the autopilot uses it to keep clear
   * of foes); the destination itself is never avoided. */
  function findPath(from, to, avoid) {
    const key = (x, y) => `${x},${y}`;
    const prev = new Map();
    const queue = [{ x: from.x, y: from.y }];
    prev.set(key(from.x, from.y), null);
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === to.x && cur.y === to.y) {
        const path = [];
        let node = cur;
        while (prev.get(key(node.x, node.y))) {
          path.unshift(node);
          node = prev.get(key(node.x, node.y));
        }
        return path;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!walkable(nx, ny, false)) continue;
        if (avoid && !(nx === to.x && ny === to.y) && avoid(nx, ny)) continue;
        if (prev.has(key(nx, ny))) continue;
        prev.set(key(nx, ny), cur);
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  return {
    state, step, findPath, tileAt, walkable, regionAt, enemyAt: (x, y) => enemyAt(state, x, y),
    itemAt, adjacentEnemy: () => adjacentEnemy(state),
    // Staging hooks, used only by the screenshot scenes: they set up a real game state.
    debugSetHp(n) { state.player.hp = n; },
    debugTeleport(x, y) { state.player.x = x; state.player.y = y; state.region = regionAt(x, y); },
  };
}
