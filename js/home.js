// Home page lifecycle: mounts animations, marquee, nav, decor, butterfly, and scroll snake
// with cleanup support so soft navigation to/from the home page stays leak-free.
import { splitChars } from './split.js';
import { playIntro } from './intro.js';
import { initScrollSnake } from './scroll_snake.js';
import { initReveals, playHero } from './reveal.js';
import { initNav } from './nav.js';
import { initDecor } from './decor.js';
import { initMarquee } from './marquee.js';
import { initButterfly } from './butterfly.js';

export function mountHome({ skipIntro = false, signal, registerCleanup } = {}) {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

    document.querySelectorAll('[data-split]').forEach(splitChars);

    let lenis = null;
    let tickerFn = null;

    if (hasGsap) {
        gsap.registerPlugin(ScrollTrigger);

        if (!reduceMotion && typeof window.Lenis !== 'undefined') {
            lenis = new Lenis({ lerp: 0.11 });
            lenis.on('scroll', ScrollTrigger.update);
            tickerFn = (time) => lenis.raf(time * 1000);
            gsap.ticker.add(tickerFn);
            gsap.ticker.lagSmoothing(0);

            registerCleanup?.(() => {
                if (tickerFn) gsap.ticker.remove(tickerFn);
                lenis?.destroy();
                lenis = null;
            });
        }
    }

    initMarquee({ reduced: reduceMotion });
    initNav({ lenis, signal });
    initScrollSnake({ signal });

    if (hasGsap && !reduceMotion) {
        initReveals();
        initDecor({ signal });

        const finishHero = () => {
            if (signal?.aborted) return;
            lenis?.start();
            playHero();
            initButterfly({ signal });
            ScrollTrigger.refresh();
        };

        const introOpts = {
            signal,
            registerCleanup,
            onReplayStart: () => lenis?.stop(),
            onReplayEnd: () => lenis?.start(),
        };

        if (skipIntro) {
            document.documentElement.classList.remove('is-intro');
            playIntro(introOpts);
            finishHero();
        } else {
            lenis?.stop();
            playIntro(introOpts).then(finishHero);
        }
    } else {
        document.documentElement.classList.remove('is-intro');
    }
}
