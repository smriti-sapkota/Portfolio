import { initMusic } from './music.js';
import { initFooter } from './footer.js';
import { initRouter, getPageSignal, initInnerHeaderHide } from './router.js';

// Inner pages: mounts the persistent music player & soft router at root,
// adds the shared footer, and hides the navbar while scrolling down.
initMusic();
initRouter();
initFooter();
initInnerHeaderHide(getPageSignal());
