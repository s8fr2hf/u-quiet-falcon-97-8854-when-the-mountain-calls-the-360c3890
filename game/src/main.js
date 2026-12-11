// Boot and the turn loop. The game moves between three screens: title, play and over.
// ?seed=N fixes the mountain. ?shot=cover|encounter|return|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady.
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(seed);
const renderer = createRenderer(canvas);

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const screen = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let screen = SCREEN_TITLE;

  function startGame(newSeed) {
    if (newSeed !== undefined) world = createWorld(newSeed);
    else world = createWorld(seed);
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.quest.name}. ${world.state.quest.clue}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    announce(world.state.outcome);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART) startGame(Math.floor(Math.random() * 4294967296));
      else if (actions & ACTION_CONFIRM) startGame();
    } else {
      const move = input.takeMove();
      const key = input.takeKey();
      if (move) {
        world.step({ type: 'move', dx: move[0], dy: move[1] });
      } else if (key === 'KeyG') {
        world.step({ type: 'pickup' });
      } else if (key === 'KeyF') {
        world.step({ type: 'flare' });
      } else if (key === 'KeyR') {
        world.step({ type: 'rest' });
      } else if (key === 'Period') {
        world.step({ type: 'wait' });
      } else if (key === 'Digit1') {
        world.step({ type: 'choice', choice: 'strike' });
      } else if (key === 'Digit2') {
        world.step({ type: 'choice', choice: 'lure' });
      } else if (key === 'Digit3') {
        world.step({ type: 'choice', choice: 'sneak' });
      } else if (key === 'Digit4') {
        world.step({ type: 'choice', choice: 'flare' });
      }
      if (world.state.over) endGame();
    }
    renderer.draw(world.state, screen);
  }

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
