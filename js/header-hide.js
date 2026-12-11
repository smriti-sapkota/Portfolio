import { initTheme } from './theme.js';
import { initMusic } from './music.js';
import { initFooter } from './footer.js';
import { initRouter, getPageSignal, initInnerHeaderHide } from './router.js';

// Inner pages: mounts the persistent theme & music controls, soft router at root,
// adds the shared footer, and hides the navbar while scrolling down.
initTheme();
initMusic();
initRouter();
initFooter();
initInnerHeaderHide(getPageSignal());
