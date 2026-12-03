import { createDeckStyles } from './deckStyles';
import { createGridStyles } from './gridStyles';
import { createLayoutStyles } from './layoutStyles';
import { createModalStyles } from './modalStyles';
import { createSelectionStyles } from './selectionStyles';
import { createTetherStyles } from './tetherStyles';

function createAppStyles() {
  return {
    ...createLayoutStyles(),
    ...createDeckStyles(),
    ...createTetherStyles(),
    ...createGridStyles(),
    ...createSelectionStyles(),
    ...createModalStyles(),
  };
}

export let styles = createAppStyles();

export function rebuildAppStyles() {
  styles = createAppStyles();
  return styles;
}
