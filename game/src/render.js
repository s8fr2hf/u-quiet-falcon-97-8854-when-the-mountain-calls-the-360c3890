// Drawing only: the world's state and the current screen in, pixels out. The logical
// playfield is 1280x720; the renderer scales it to the window. All text is drawn with
// the canvas, so the game needs no font files and no network.
import { ENEMY, FONT, GEAR, MAP, PALETTE, REGION_NAMES, TILE } from './config.js';
import { dist, nearbyEnemy } from './combat.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const FIELD = { width: 1280, height: 720 };
const CELL = { w: 14, h: 19 };
const MAP_X = 16;
const MAP_Y = 44;
const PANEL_X = 844;
const PANEL_W = 420;

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = '#232936';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
    text(label, x + w + 8, y + h - 2, 13, PALETTE.text, 'left');
  }

  function tileColor(state, x, y) {
    const t = state.tiles[y][x];
    switch (t) {
      case TILE.WALL: return PALETTE.wall;
      case TILE.SCREE: return PALETTE.scree;
      case TILE.LOOSE: return PALETTE.loose;
      case TILE.LEDGE: return PALETTE.ledge;
      case TILE.WIND: return PALETTE.wind;
      case TILE.ROCKFALL: return PALETTE.rockfall;
      case TILE.DOOR: return PALETTE.door;
      case TILE.ENTRANCE: return PALETTE.entrance;
      default: return PALETTE.floor;
    }
  }

  function drawLegend() {
    text('@ you   # rock   . trail   + gate   E trailhead   , scree — chargers slip here', MAP_X, 606, 13, PALETTE.muted, 'left');
    text('^ loose rock   = narrow ledge   ~ wind — stops spits   C charger   S spitter', MAP_X, 628, 13, PALETTE.muted, 'left');
    text('A ambusher (hidden!)   B beast   r rope   l lantern   p crampons   h charm   f flare   o food', MAP_X, 650, 13, PALETTE.muted, 'left');
    text('Bump a foe to strike it. Lure chargers onto scree. Wind blocks spitter shots.', MAP_X, 678, 13, PALETTE.bright, 'left');
  }

  function drawMap(state) {
    const p = state.player;
    const light = p.gear.has('lantern') ? 9 : 7;
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(MAP_X - 4, MAP_Y - 4, MAP.width * CELL.w + 8, MAP.height * CELL.h + 8);
    for (let y = 0; y < MAP.height; y += 1) {
      for (let x = 0; x < MAP.width; x += 1) {
        const d = dist(x, y, p.x, p.y);
        const dim = d > light;
        const cx = MAP_X + x * CELL.w + CELL.w / 2;
        const cy = MAP_Y + y * CELL.h + CELL.h - 4;
        let ch = state.tiles[y][x];
        let color = tileColor(state, x, y);
        if (ch === TILE.FLOOR) color = dim ? PALETTE.floorDim : PALETTE.floor;
        // The objective marker, where it waits.
        if (!state.objective.taken && state.objective.x === x && state.objective.y === y && state.quest.type !== 'beast') {
          ch = state.objective.char;
          color = dim ? '#8a7a3a' : PALETTE.objective;
        }
        text(ch, cx, cy, 15, dim ? '#5d6678' : color, 'center');
      }
    }
    // Items on the ground.
    for (const it of state.items) {
      const d = dist(it.x, it.y, p.x, p.y);
      if (d > light) continue;
      const cx = MAP_X + it.x * CELL.w + CELL.w / 2;
      const cy = MAP_Y + it.y * CELL.h + CELL.h - 4;
      text(GEAR[it.kind].char, cx, cy, 15, PALETTE.gear, 'center', true);
    }
    // Foes.
    for (const e of state.enemies) {
      const d = dist(e.x, e.y, p.x, p.y);
      const hidden = e.kind === 'ambusher' && !e.revealed && !p.gear.has('lantern') && d > 2;
      if (hidden || d > light + 1) continue;
      const cx = MAP_X + e.x * CELL.w + CELL.w / 2;
      const cy = MAP_Y + e.y * CELL.h + CELL.h - 4;
      const color = e.kind === 'charger' ? PALETTE.charger : e.kind === 'spitter' ? PALETTE.spitter : e.kind === 'beast' ? PALETTE.beast : PALETTE.ambusher;
      if (e.charging) {
        context.fillStyle = 'rgba(229,83,75,0.35)';
        context.fillRect(MAP_X + e.x * CELL.w, MAP_Y + e.y * CELL.h, CELL.w, CELL.h);
        text('!', cx, MAP_Y + e.y * CELL.h - 2, 13, '#ff6b6b', 'center', true);
      }
      if (e.stunned > 0) {
        context.fillStyle = 'rgba(255,216,102,0.25)';
        context.fillRect(MAP_X + e.x * CELL.w, MAP_Y + e.y * CELL.h, CELL.w, CELL.h);
      }
      text(e.char, cx, cy, 15, color, 'center', true);
    }
    // The adventurer.
    const pcx = MAP_X + p.x * CELL.w + CELL.w / 2;
    const pcy = MAP_Y + p.y * CELL.h + CELL.h - 4;
    context.fillStyle = 'rgba(255,216,102,0.22)';
    context.fillRect(MAP_X + p.x * CELL.w, MAP_Y + p.y * CELL.h, CELL.w, CELL.h);
    text('@', pcx, pcy, 15, PALETTE.player, 'center', true);
  }

  function drawPanel(state) {
    const p = state.player;
    const q = state.quest;
    let y = 30;
    context.fillStyle = PALETTE.panel;
    context.fillRect(PANEL_X - 8, 12, PANEL_W + 16, FIELD.height - 24);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(PANEL_X - 8, 12, PANEL_W + 16, FIELD.height - 24);

    text('WHEN THE MOUNTAIN CALLS', PANEL_X, y, 16, PALETTE.bright, 'left', true);
    y += 22;
    text(`Seed ${state.seed}  ·  Turn ${state.turn}`, PANEL_X, y, 13, PALETTE.muted, 'left');
    y += 24;
    text(`REGION ${state.region + 1} OF 9 — ${REGION_NAMES[state.region].toUpperCase()}`, PANEL_X, y, 14, PALETTE.text, 'left', true);
    y += 22;
    text(`QUEST: ${q.name}`, PANEL_X, y, 13, PALETTE.quest, 'left', true);
    y += 18;
    for (const line of wrapText(q.clue, 46)) {
      text(line, PANEL_X, y, 13, PALETTE.muted, 'left');
      y += 17;
    }
    y += 8;
    bar(PANEL_X, y, 150, 12, p.hp / p.maxHp, PALETTE.hp, `HP ${p.hp}/${p.maxHp}`);
    y += 22;
    bar(PANEL_X, y, 150, 12, p.stamina / p.maxStamina, PALETTE.stamina, `Stamina ${p.stamina}`);
    y += 24;
    text(`Flares: ${p.flares}   Kills: ${p.kills}   Regions seen: ${state.visited.size}/9`, PANEL_X, y, 13, PALETTE.text, 'left');
    y += 22;
    const gear = [...p.gear];
    text(`GEAR: ${gear.length === 0 ? 'none yet — search the pass' : gear.map((g) => GEAR[g].name).join(', ')}`, PANEL_X, y, 13, PALETTE.gear, 'left');
    y += 20;
    if (state.questDone) {
      text('QUEST DONE — return to the Trailhead (E)!', PANEL_X, y, 13, PALETTE.quest, 'left', true);
      y += 20;
    }
    if (state.changed) {
      text('!!! THE PASS HAS CHANGED !!!', PANEL_X, y, 13, PALETTE.changed, 'left', true);
      y += 18;
      for (const note of state.changeNotes.slice(0, 3)) {
        for (const line of wrapText('· ' + note, 46)) {
          text(line, PANEL_X, y, 12, PALETTE.changed, 'left');
          y += 16;
        }
      }
      y += 4;
    }
    // The tactical choice: the heart of the game, shown whenever a foe is near.
    const foe = nearbyEnemy(state, 2);
    if (foe && !state.over) {
      y += 6;
      context.fillStyle = '#2a2118';
      const boxTop = y - 14;
      text('TACTICAL CHOICE — a foe is near:', PANEL_X, y, 13, PALETTE.bright, 'left', true);
      y += 19;
      const screeNear = hasTileNear(state, TILE.SCREE, 2);
      const windNear = hasTileNear(state, TILE.WIND, 2);
      const lines = [
        '[1] Strike it now (4 dmg, 6 if stunned)',
        '[2] Lure it — chargers charge at your shout',
        '[3] Slip away unseen (2 stamina, foes hold)',
        '[4] Spend a flare — foes within 3 scatter',
      ];
      for (const line of lines) {
        text(line, PANEL_X, y, 13, PALETTE.text, 'left');
        y += 17;
      }
      let hint = '';
      if (foe.kind === 'charger' && screeNear) hint = 'Scree is close — lure the charger onto it and it falls!';
      else if (foe.kind === 'spitter' && windNear) hint = 'Wind gusts nearby — spitter shots cannot cross them.';
      else if (foe.kind === 'ambusher' && !p.gear.has('lantern')) hint = 'Something hides here — a lantern would show it.';
      else if (foe.charging) hint = 'It is charging! Step aside or make it meet the scree.';
      if (hint !== '') {
        for (const line of wrapText('Hint: ' + hint, 46)) {
          text(line, PANEL_X, y, 12, PALETTE.bright, 'left');
          y += 16;
        }
      }
      context.strokeStyle = PALETTE.bright;
      context.strokeRect(PANEL_X - 8, boxTop, PANEL_W + 16, y - boxTop + 6);
      y += 10;
    }
    // Message log.
    y += 6;
    text('— THE PASS SPEAKS —', PANEL_X, y, 12, PALETTE.muted, 'left', true);
    y += 18;
    for (const message of state.log.slice(-5)) {
      for (const line of wrapText(message, 46)) {
        text(line, PANEL_X, y, 12, PALETTE.text, 'left');
        y += 15;
      }
    }
    text('ASCII only — no external art. Built by PiL for make.fun.', PANEL_X, FIELD.height - 52, 12, PALETTE.muted, 'left');
    text('Move: arrows / WASD / HJKL · G take · F flare', PANEL_X, FIELD.height - 34, 12, PALETTE.muted, 'left');
    text('. wait · R rest · 1-4 tactical choice near a foe', PANEL_X, FIELD.height - 16, 12, PALETTE.muted, 'left');
  }

  function hasTileNear(state, tile, range) {
    const p = state.player;
    for (let y = p.y - range; y <= p.y + range; y += 1) {
      for (let x = p.x - range; x <= p.x + range; x += 1) {
        if (state.tiles[y] && state.tiles[y][x] === tile) return true;
      }
    }
    return false;
  }

  function drawTitle(state) {
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const mountain = [
      '               /\\',
      '              /  \\        /\\',
      '             /    \\      /  \\    /\\',
      '            /      \\    /    \\  /  \\',
      '           /   /\\   \\  /  /\\  \\/    \\',
      '          /   /  \\   \\/  /  \\      /\\ \\',
      '         /___/    \\_____/    \\____/  \\__\\',
    ];
    let y = 120;
    for (const line of mountain) {
      text(line, FIELD.width / 2, y, 20, PALETTE.wall, 'center');
      y += 26;
    }
    y += 20;
    text('WHEN THE MOUNTAIN CALLS', FIELD.width / 2, y, 40, PALETTE.bright, 'center', true);
    y += 48;
    text('An ASCII roguelike — nine regions, one quest, a pass that changes behind you', FIELD.width / 2, y, 16, PALETTE.text, 'center');
    y += 40;
    const q = state.quest;
    text(`Seed ${state.seed} — ${q.name}`, FIELD.width / 2, y, 16, PALETTE.quest, 'center', true);
    y += 26;
    for (const line of wrapText(q.clue, 80)) {
      text(line, FIELD.width / 2, y, 14, PALETTE.muted, 'center');
      y += 20;
    }
    y += 30;
    text('Arrows / WASD / HJKL to move — one key, one turn. Bump a foe to strike it.', FIELD.width / 2, y, 14, PALETTE.text, 'center');
    y += 24;
    text('Lure chargers onto scree. Hide from spitters in the wind. Spend flares wisely.', FIELD.width / 2, y, 14, PALETTE.text, 'center');
    y += 24;
    text('Death ends the run. Finish the quest, then walk home through a changed pass.', FIELD.width / 2, y, 14, PALETTE.text, 'center');
    y += 48;
    text('— PRESS ENTER TO CLIMB —', FIELD.width / 2, y, 18, PALETTE.bright, 'center', true);
    y += 40;
    text('ASCII only — no external art. Built by PiL for make.fun.', FIELD.width / 2, y, 12, PALETTE.muted, 'center');
  }

  function drawOver(state) {
    context.fillStyle = 'rgba(13,15,20,0.92)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const cx = FIELD.width / 2;
    let y = 150;
    if (state.won) {
      text('THE MOUNTAIN LETS YOU GO', cx, y, 36, PALETTE.quest, 'center', true);
    } else {
      text('YOU DIED', cx, y, 44, PALETTE.hp, 'center', true);
    }
    y += 56;
    for (const line of wrapText(state.outcome, 72)) {
      text(line, cx, y, 16, PALETTE.text, 'center');
      y += 24;
    }
    y += 28;
    const p = state.player;
    const stats = [
      `Turns: ${state.turn}    Kills: ${p.kills}    Regions seen: ${state.visited.size} of 9`,
      `Damage dealt: ${state.stats.damageDealt}    Damage taken: ${state.stats.damageTaken}`,
      `Gear carried: ${[...p.gear].map((g) => GEAR[g].name).join(', ') || 'none'}    Flares left: ${p.flares}`,
      `Quest: ${state.quest.name} — ${state.questDone ? 'DONE' : 'unfinished'}`,
    ];
    for (const line of stats) {
      text(line, cx, y, 15, PALETTE.muted, 'center');
      y += 24;
    }
    y += 36;
    text('ASCII only — no external art. Built by PiL for make.fun.', cx, y, 12, PALETTE.muted, 'center');
    y += 30;
    text('Press R for a new mountain · ENTER to climb this seed again', cx, y, 15, PALETTE.bright, 'center', true);
  }

  function draw(state, screen) {
    resize();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state);
      return;
    }
    drawMap(state);
    drawLegend();
    drawPanel(state);
    text(`WHEN THE MOUNTAIN CALLS — Seed ${state.seed}`, MAP_X, 28, 16, PALETTE.bright, 'left', true);
    text('One @, nine regions, one quest.', MAP_X + 430, 28, 13, PALETTE.muted, 'left');
    if (screen === SCREEN_OVER) drawOver(state);
  }

  return { draw, resize };
}
