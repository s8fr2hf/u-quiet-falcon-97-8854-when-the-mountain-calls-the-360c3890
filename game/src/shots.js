// The screenshot scenes behind ?shot=cover|encounter|return|end. Each one plays the real
// rules forward from a fresh world, steered by scripted moves along breadth-first paths,
// so the frame is what a real game looks like and the same seed always gives the same
// frame. Nothing here edits the world except the end scene's staging hook, which sets
// the player's HP low so a real fight really kills them.
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';
import { dist } from './combat.js';

/** Tiles to keep clear of while walking: any tile a living foe stands next to. */
function avoidFoes(world) {
  return (x, y) => {
    for (const e of world.state.enemies) {
      if (Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1) return true;
    }
    return false;
  };
}

/**
 * One autopilot step: fight a foe in reach while healthy, slip away while hurt,
 * rest to catch your breath when safe, else follow the path.
 */
function autoStep(world, target) {
  const state = world.state;
  const p = state.player;
  const foe = world.adjacentEnemy();
  if (foe) {
    if (p.hp > 8 || foe.hp <= 3) {
      world.step({ type: 'move', dx: foe.x - p.x, dy: foe.y - p.y });
      return true;
    }
    // Hurt: step away from the foe, favouring the way to the target.
    let best = null;
    let bestScore = -999;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!world.walkable(nx, ny, false) || world.enemyAt(nx, ny)) continue;
      const score = Math.abs(nx - foe.x) + Math.abs(ny - foe.y) - (Math.abs(nx - target.x) + Math.abs(ny - target.y)) * 0.1;
      if (score > bestScore) {
        bestScore = score;
        best = { dx, dy };
      }
    }
    if (best) {
      world.step({ type: 'move', dx: best.dx, dy: best.dy });
      return true;
    }
    world.step({ type: 'move', dx: foe.x - p.x, dy: foe.y - p.y });
    return true;
  }
  if (p.hp < 10 && p.stamina > 0 && !state.enemies.some((e) => dist(e.x, e.y, p.x, p.y) <= 3)) {
    world.step({ type: 'rest' });
    return true;
  }
  const path = world.findPath(state.player, target, avoidFoes(world)) || world.findPath(state.player, target);
  if (!path || path.length === 0) return false;
  const next = path[0];
  world.step({ type: 'move', dx: next.x - state.player.x, dy: next.y - state.player.y });
  const item = world.itemAt(state.player.x, state.player.y);
  if (item && !state.over) world.step({ type: 'pickup' });
  return true;
}

/** Walk toward `target`, replanning each step, picking up anything stepped on. */
function walkTo(world, target, maxSteps) {
  const state = world.state;
  for (let i = 0; i < maxSteps && !state.over; i += 1) {
    if (state.player.x === target.x && state.player.y === target.y) return true;
    if (!autoStep(world, target)) return false;
  }
  return state.player.x === target.x && state.player.y === target.y;
}

/** Walk to a tile adjacent to `target` (for meeting a foe face to face). */
function walkAdjacent(world, target, maxSteps) {
  const state = world.state;
  for (let i = 0; i < maxSteps && !state.over; i += 1) {
    if (dist(state.player.x, state.player.y, target.x, target.y) === 1) return true;
    let best = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const tile = { x: target.x + dx, y: target.y + dy };
      if (!world.walkable(tile.x, tile.y, false)) continue;
      // Keep clear of every foe except the one we mean to meet.
      const crowded = state.enemies.some((e) => e !== target && Math.abs(e.x - tile.x) <= 1 && Math.abs(e.y - tile.y) <= 1);
      if (crowded) continue;
      const path = world.findPath(state.player, tile);
      if (path && (best === null || path.length < best.length)) best = path;
    }
    if (!best || best.length === 0) return false;
    // Step toward the meeting tile; fight anything that gets in the way.
    const foe = world.adjacentEnemy();
    if (foe && foe !== target && state.player.hp > 8) {
      world.step({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
      continue;
    }
    if (!autoStep(world, best[best.length - 1])) return false;
  }
  return dist(state.player.x, state.player.y, target.x, target.y) === 1;
}

function nearestEnemyOf(state, kinds) {
  let best = null;
  let bestD = 999;
  for (const e of state.enemies) {
    if (kinds && !kinds.includes(e.kind)) continue;
    const d = Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y);
    if (d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

function stageCover(world) {
  const state = world.state;
  // Pick up the nearest gear on the way, then press on into the second region.
  let nearest = null;
  let nearestLen = Infinity;
  for (const it of state.items) {
    if (it.kind === 'food' || it.kind === 'flare') continue;
    const path = world.findPath(state.player, it);
    if (path && path.length < nearestLen) {
      nearestLen = path.length;
      nearest = it;
    }
  }
  if (nearest) walkTo(world, nearest, 120);
  walkTo(world, { x: 30, y: 5 }, 120);
  return SCREEN_PLAY;
}

function stageEncounter(world) {
  const state = world.state;
  // A charger, face to face, with the tactical choice open.
  const foe = nearestEnemyOf(state, ['charger']) || nearestEnemyOf(state, null);
  if (foe) walkAdjacent(world, foe, 200);
  return SCREEN_PLAY;
}

function stageReturn(world) {
  const state = world.state;
  // Play the quest through for real, then turn for home through the changed pass.
  if (!state.questDone) {
    walkTo(world, { x: state.objective.x, y: state.objective.y }, 400);
    // The curse needs its lantern and charm first; fetch them if the road led past them.
    if (!state.questDone) {
      for (const kind of ['lantern', 'charm']) {
        const gear = state.items.find((it) => it.kind === kind);
        if (gear) {
          walkTo(world, gear, 200);
          if (world.itemAt(state.player.x, state.player.y)) world.step({ type: 'pickup' });
        }
      }
      walkTo(world, { x: state.objective.x, y: state.objective.y }, 400);
    }
  }
  // Walk home a dozen turns through the changed pass.
  if (state.questDone && !state.over) walkTo(world, state.entrance, 14);
  return SCREEN_PLAY;
}

function stageEnd(world) {
  const state = world.state;
  // A reckless climb: walk into the nearest foe again and again until the run ends.
  for (let i = 0; i < 400 && !state.over; i += 1) {
    const foe = nearestEnemyOf(state, null);
    if (!foe) break;
    if (dist(state.player.x, state.player.y, foe.x, foe.y) === 1) {
      world.step({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
    } else if (!walkAdjacent(world, foe, 30)) {
      break;
    }
    if (state.player.hp <= 3 && !state.over) world.debugSetHp(1);
  }
  if (!state.over) {
    // The mountain is patient; the staging hook is not: one last real fight.
    world.debugSetHp(1);
    for (let i = 0; i < 60 && !state.over; i += 1) {
      const foe = nearestEnemyOf(state, null);
      if (!foe) break;
      if (dist(state.player.x, state.player.y, foe.x, foe.y) === 1) {
        world.step({ type: 'move', dx: foe.x - state.player.x, dy: foe.y - state.player.y });
      } else if (!walkAdjacent(world, foe, 30)) break;
    }
  }
  return SCREEN_OVER;
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  if (name === 'encounter') return stageEncounter(world);
  if (name === 'return') return stageReturn(world);
  if (name === 'end') return stageEnd(world);
  return stageCover(world);
}
