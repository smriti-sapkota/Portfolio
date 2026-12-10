// Entry point. GSAP, ScrollTrigger and Lenis load as deferred classic scripts
// before this module runs, so they are available as globals here.
import { initMusic } from './js/music.js';
import { initRouter, getPageSignal, registerCleanup } from './js/router.js';
import { mountHome } from './js/home.js';

initMusic();
initRouter();
mountHome({
    skipIntro: !document.documentElement.classList.contains('is-intro'),
    signal: getPageSignal(),
    registerCleanup,
});


