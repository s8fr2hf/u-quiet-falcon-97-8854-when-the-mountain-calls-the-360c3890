// Enemy behaviour and the player's tactical choices. This file knows nothing about
// drawing or the browser: it works on the world's state and a small api the world
// supplies ({ walkable, tileAt, isWindBetween, log }).
import { ENEMY, PLAYER, TILE } from './config.js';

export function dist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

/** Which of the nine regions a tile belongs to (doors count for the region beside them). */
export function regionOf(state, pos) {
  const x = pos.x;
  const y = pos.y;
  const col = x < 19 ? 0 : x < 38 ? 1 : 2;
  const row = y < 9 ? 0 : y < 18 ? 1 : 2;
  return row * 3 + col;
}

function losClear(api, ax, ay, bx, by) {
  // Straight-line sight only along rows, columns and 45-degree diagonals.
  const dx = Math.sign(bx - ax);
  const dy = Math.sign(by - ay);
  if (dx !== 0 && dy !== 0 && Math.abs(bx - ax) !== Math.abs(by - ay)) return false;
  let x = ax + dx;
  let y = ay + dy;
  while (x !== bx || y !== by) {
    if (api.tileAt(x, y) === TILE.WALL || api.tileAt(x, y) === TILE.ROCKFALL) return false;
    x += dx;
    y += dy;
  }
  return true;
}

/** The enemy on (x, y), or null. */
export function enemyAt(state, x, y) {
  for (const e of state.enemies) if (e.x === x && e.y === y) return e;
  return null;
}

/** The nearest living enemy adjacent to the player, or null. */
export function adjacentEnemy(state) {
  let best = null;
  let bestD = 99;
  for (const e of state.enemies) {
    const d = dist(e.x, e.y, state.player.x, state.player.y);
    if (d === 1 && d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

/** Any enemy within `range` of the player (for the choice panel). */
export function nearbyEnemy(state, range) {
  let best = null;
  let bestD = 99;
  for (const e of state.enemies) {
    const d = dist(e.x, e.y, state.player.x, state.player.y);
    if (d <= range && d < bestD) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

function stepToward(state, api, e, tx, ty, avoidScree) {
  const dx = Math.sign(tx - e.x);
  const dy = Math.sign(ty - e.y);
  const tries = [];
  if (Math.abs(tx - e.x) >= Math.abs(ty - e.y)) {
    tries.push([dx, 0], [0, dy], [0, -dy], [-dx, 0]);
  } else {
    tries.push([0, dy], [dx, 0], [-dx, 0], [0, -dy]);
  }
  for (const [sx, sy] of tries) {
    if (sx === 0 && sy === 0) continue;
    const nx = e.x + sx;
    const ny = e.y + sy;
    if (!api.walkable(nx, ny, true)) continue;
    if (enemyAt(state, nx, ny)) continue;
    if (nx === state.player.x && ny === state.player.y) continue;
    if (avoidScree && api.tileAt(nx, ny) === TILE.SCREE) continue;
    e.x = nx;
    e.y = ny;
    return true;
  }
  return false;
}

function stepAway(state, api, e) {
  const p = state.player;
  const dx = Math.sign(e.x - p.x);
  const dy = Math.sign(e.y - p.y);
  const tries = [[dx, 0], [0, dy], [dx, dy], [-dy, dx], [dy, -dx], [0, -dy], [-dx, 0]];
  for (const [sx, sy] of tries) {
    if (sx === 0 && sy === 0) continue;
    const nx = e.x + sx;
    const ny = e.y + sy;
    if (!api.walkable(nx, ny, true)) continue;
    if (enemyAt(state, nx, ny)) continue;
    if (nx === p.x && ny === p.y) continue;
    e.x = nx;
    e.y = ny;
    return true;
  }
  return false;
}

function hitPlayer(state, api, e, damage, verb) {
  state.player.hp -= damage;
  state.stats.damageTaken += damage;
  api.log(`${e.name} ${verb} you for ${damage}.`);
}

function chargerAct(state, api, e) {
  const p = state.player;
  const d = dist(e.x, e.y, p.x, p.y);
  const aligned = e.x === p.x || e.y === p.y;
  e.cool = Math.max(0, (e.cool || 0) - 1);
  if ((e.winded || 0) > 0) {
    // Winded after a blow: it stands and catches its breath, and you can slip away.
    e.winded -= 1;
    return;
  }
  if (e.charging) {
    // The charge: two tiles straight at the player. Loose scree underfoot ends it badly.
    e.charging = false;
    e.cool = 2; // Winded after a charge: it cannot wind up again at once.
    for (let step = 0; step < 2; step += 1) {
      const nx = e.x + Math.sign(p.x - e.x);
      const ny = e.y + Math.sign(p.y - e.y);
      if (nx === p.x && ny === p.y) {
        // Reached the player: gore them here, never on top of them.
        hitPlayer(state, api, e, ENEMY[e.kind].charge, 'gores');
        e.winded = 1;
        return;
      }
      if (!api.walkable(nx, ny, true) || enemyAt(state, nx, ny)) break;
      e.x = nx;
      e.y = ny;
      if (api.tileAt(nx, ny) === TILE.SCREE) {
        e.stunned = 2;
        e.hp -= 3;
        state.stats.damageDealt += 3;
        api.log(`${e.name} charges onto the scree and goes down hard! (stunned, 3 dmg)`);
        if (e.hp <= 0) {
          api.log(`${e.name} is finished.`);
          state.enemies.splice(state.enemies.indexOf(e), 1);
          state.player.kills += 1;
        }
        return;
      }
    }
    if (dist(e.x, e.y, p.x, p.y) === 1) {
      hitPlayer(state, api, e, ENEMY[e.kind].charge, 'gores');
      e.winded = 1;
    }
    return;
  }
  if (e.cool === 0 && d <= ENEMY[e.kind].sight && aligned && d >= 2 && d <= 4 && losClear(api, e.x, e.y, p.x, p.y)) {
    e.charging = true;
    api.log(`${e.name} lowers its head and paws the ground — it will charge!`);
    return;
  }
  if (d === 1) {
    // Already beside you when its turn starts: it spends the turn on the blow.
    hitPlayer(state, api, e, ENEMY[e.kind].bump, 'butts');
    e.winded = 1;
    return;
  }
  // Otherwise it moves — and a foe that moved this turn does not strike, so you can
  // always break away from a fight by stepping back.
  if (d <= ENEMY[e.kind].sight) stepToward(state, api, e, p.x, p.y, true);
}

function spitterAct(state, api, e) {
  const p = state.player;
  const d = dist(e.x, e.y, p.x, p.y);
  e.cool = Math.max(0, (e.cool || 0) - 1);
  if (d <= ENEMY.spitter.sight && losClear(api, e.x, e.y, p.x, p.y)) {
    if (!api.isWindBetween(e.x, e.y, p.x, p.y) && e.cool === 0) {
      e.cool = 3;
      hitPlayer(state, api, e, ENEMY.spitter.spit, 'spits at');
      return;
    }
    if (d < 3) stepAway(state, api, e);
    return;
  }
  if (d <= ENEMY.spitter.sight + 1) stepToward(state, api, e, p.x, p.y, false);
}

function ambusherAct(state, api, e) {
  const p = state.player;
  const d = dist(e.x, e.y, p.x, p.y);
  if ((e.winded || 0) > 0) {
    e.winded -= 1;
    return;
  }
  if (d === 1) {
    if (!e.revealed) {
      e.revealed = true;
      api.log(`An ambusher bursts from the shadows!`);
    }
    hitPlayer(state, api, e, ENEMY.ambusher.bump, 'rakes');
    e.winded = 1;
    return;
  }
  // A foe that moved this turn does not strike, so you can always break away.
  if (d <= 4) stepToward(state, api, e, p.x, p.y, false);
}

/** One enemy turn for every living enemy. `luring` makes chargers charge at once.
 * Foes hold their own region: they never follow you through a gate, so every region's
 * fight stays that region's fight. */
export function enemyTurn(state, api, luring) {
  for (const e of [...state.enemies]) {
    if (e.stunned > 0) {
      e.stunned -= 1;
      continue;
    }
    if (e.flee > 0) {
      e.flee -= 1;
      stepAway(state, api, e);
      continue;
    }
    if (regionOf(state, e) !== regionOf(state, state.player)) continue;
    if (luring && (e.kind === 'charger' || e.kind === 'beast')) {
      const p = state.player;
      if ((e.x === p.x || e.y === p.y) && dist(e.x, e.y, p.x, p.y) <= 5 && losClear(api, e.x, e.y, p.x, p.y)) {
        e.charging = true;
        api.log(`${e.name} takes the bait and charges!`);
        continue;
      }
    }
    if (e.kind === 'charger' || e.kind === 'beast') chargerAct(state, api, e);
    else if (e.kind === 'spitter') spitterAct(state, api, e);
    else if (e.kind === 'ambusher') ambusherAct(state, api, e);
  }
}

/** The player strikes `e`. Stunned foes take a crit. Returns true if it died. */
export function playerStrike(state, api, e) {
  const crit = e.stunned > 0;
  const damage = crit ? PLAYER.crit : PLAYER.strike;
  e.hp -= damage;
  state.stats.damageDealt += damage;
  api.log(crit ? `You strike the stunned ${e.name} for ${damage}!` : `You strike the ${e.name} for ${damage}.`);
  if (e.hp <= 0) {
    api.log(`The ${e.name} falls.`);
    state.enemies.splice(state.enemies.indexOf(e), 1);
    state.player.kills += 1;
    return true;
  }
  return false;
}

/**
 * Resolve a tactical choice (keys 1-4) when a foe is near. Each choice is a real trade:
 * strike now, lure the charger onto the scree, slip away unseen (stamina), or spend a flare.
 * Returns a short description of what happened, for the log.
 */
export function resolveChoice(state, api, choice) {
  const p = state.player;
  if (choice === 'strike') {
    const e = adjacentEnemy(state);
    if (!e) return 'No foe in reach to strike.';
    playerStrike(state, api, e);
    return 'strike';
  }
  if (choice === 'lure') {
    state.luring = true;
    api.log('You plant your feet and shout. Something is coming for you...');
    return 'lure';
  }
  if (choice === 'sneak') {
    if (p.stamina < 2) {
      api.log('Too winded to slip away (needs 2 stamina).');
      return 'blocked';
    }
    p.stamina -= 2;
    state.sneaking = true;
    api.log('You melt into the shadows. The pass holds its breath.');
    return 'sneak';
  }
  if (choice === 'flare') {
    if (p.flares <= 0) {
      api.log('No flares left.');
      return 'blocked';
    }
    p.flares -= 1;
    let scared = 0;
    for (const e of state.enemies) {
      if (dist(e.x, e.y, p.x, p.y) <= 3) {
        e.flee = 2;
        scared += 1;
      }
    }
    api.log(`The flare hisses red — ${scared} foe(s) scatter.`);
    return 'flare';
  }
  return 'blocked';
}
