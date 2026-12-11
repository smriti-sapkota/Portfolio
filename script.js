// Entry point. GSAP, ScrollTrigger and Lenis load as deferred classic scripts
// before this module runs, so they are available as globals here.
import { initTheme } from './js/theme.js';
import { initMusic } from './js/music.js';
import { initRouter, getPageSignal, registerCleanup } from './js/router.js';
import { mountHome } from './js/home.js';

initTheme();
initMusic();
initRouter();
mountHome({
    skipIntro: !document.documentElement.classList.contains('is-intro'),
    signal: getPageSignal(),
    registerCleanup,
});


