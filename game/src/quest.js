// The seed's one quest. Exactly one quest per seed, always with a true clue: the clue
// names the region and the landmark, so a player who reads it can walk straight there.
import { randInt, randPick } from './random.js';
import { REGION_NAMES } from './config.js';

const QUEST_TYPES = ['relic', 'curse', 'beast'];

const RELICS = ['the Sun Disk', 'the Frost Bell', 'the Ember Crown'];
const CURSES = ['the White Silence', 'the Stone Sleep', 'the Endless Winter'];
const BEASTS = ['the Beast of the Pass', 'Old Grey-Maw', 'the Cliff-Wraith'];

/**
 * Build the quest for a seed. `random` is the world's seeded generator, already advanced
 * past map generation, so the quest is a function of the seed alone.
 * Returns { type, name, targetRegion, targetName, clue, objectiveChar, objectiveName,
 *   gateGear, gateText, doneText }.
 */
export function questForSeed(random) {
  const type = randPick(random, QUEST_TYPES);
  // The objective always waits in the far half of the pass (regions 5-9).
  const targetRegion = randInt(random, 4, 8);
  const targetName = REGION_NAMES[targetRegion];

  if (type === 'relic') {
    const relic = randPick(random, RELICS);
    return {
      type, name: `Recover ${relic}`,
      targetRegion, targetName,
      clue: `CLUE: ${relic} sleeps beyond the narrow ledge in ${targetName} (region ${targetRegion + 1}). Bring rope.`,
      objectiveChar: '&', objectiveName: relic,
      gateGear: 'rope',
      gateText: 'The ledge is too narrow to cross safely. You need rope.',
      doneText: `${relic} recovered! The mountain groans — the pass behind you is changing. Return to the Trailhead.`,
    };
  }
  if (type === 'curse') {
    const curse = randPick(random, CURSES);
    return {
      type, name: `Break ${curse}`,
      targetRegion, targetName,
      clue: `CLUE: The shrine that holds ${curse} stands in the dark of ${targetName} (region ${targetRegion + 1}). Bring a lantern — and a sun-charm.`,
      objectiveChar: '%', objectiveName: 'the old shrine',
      gateGear: 'lantern',
      gateText: 'It is pitch dark here. Without a lantern you cannot find the shrine.',
      doneText: `${curse} is broken! The mountain groans — the pass behind you is changing. Return to the Trailhead.`,
    };
  }
  const beast = randPick(random, BEASTS);
  return {
    type, name: `Drive out ${beast}`,
    targetRegion, targetName,
    clue: `CLUE: ${beast} dens among the loose rock of ${targetName} (region ${targetRegion + 1}). Crampons will keep your footing.`,
    objectiveChar: 'B', objectiveName: beast,
    gateGear: 'crampons',
    gateText: 'Loose rock shifts under every step here. Crampons would hold you.',
    doneText: `${beast} is driven out! The mountain groans — the pass behind you is changing. Return to the Trailhead.`,
  };
}
