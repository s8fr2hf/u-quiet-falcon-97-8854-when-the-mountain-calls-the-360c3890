// Keyboard input, turn-based: one keypress is one action, queued as a single move so a
// press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_RESTART = 2;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
  KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
};

export function createInput() {
  let move = null;
  let actions = 0;
  let key = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      event.preventDefault();
      return;
    }
    if (MOVES[event.code]) {
      move = MOVES[event.code];
    } else if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESTART;
    } else {
      key = event.code;
    }
    event.preventDefault();
  });

  return {
    /** The queued move, if any — take it once. */
    takeMove() {
      const taken = move;
      move = null;
      return taken;
    },
    /** One-shot actions since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last single-press key (G, F, ., 1-4), taken once. */
    takeKey() {
      const taken = key;
      key = null;
      return taken;
    },
  };
}
