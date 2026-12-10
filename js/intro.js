// Name splash: the "smriti" artwork pops in, zooms into the gap inside the "m",
// the screen floods mint green, and the green overlay slides from top to bottom
// to reveal the page.
const IMG_W = 1513;
const IMG_H = 1039;
// Mint pocket inside the first "m" (image pixels) that the zoom dives into
const FOCUS = { x: 556, y: 525 };

// Horizontal centre of each letter (image pixels): s m r i t i
const LETTER_X = [360, 612, 846, 970, 1082, 1196];

export function playIntro() {
    const root = document.documentElement;
    const intro = document.querySelector('.intro');
    if (!intro || !root.classList.contains('is-intro')) return Promise.resolve();

    // Scripts arrived in time, so the CSS failsafe is no longer needed
    intro.style.animation = 'none';

    const stage = intro.querySelector('.intro__stage');
    const letters = intro.querySelectorAll('.intro__letter');
    const img = letters[0];
    const fill = intro.querySelector('.intro__fill');
    const skip = intro.querySelector('.intro__skip');

    return new Promise((resolve) => {
        const finish = () => {
            intro.remove();
            root.classList.remove('is-intro');
            resolve();
        };

        const start = () => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const s = Math.min(vw / IMG_W, vh / IMG_H);
            const zoom = Math.min(Math.hypot(vw, vh) / (10 * s), 110);

            const tl = gsap.timeline();

            // 1. the letters of "smriti" drop in one after another
            tl.from(letters, {
                yPercent: 35,
                scale: 0.6,
                rotation: () => gsap.utils.random(-12, 12),
                opacity: 0,
                transformOrigin: (i) => `${(LETTER_X[i] / IMG_W) * 100}% 52%`, // each letter pivots on itself
                duration: 0.6,
                ease: 'back.out(2)',
                stagger: 0.1,
            });

            // 2. a wave rolls through the word
            tl.to(letters, {
                yPercent: -7,
                duration: 0.28,
                ease: 'sine.inOut',
                yoyo: true,
                repeat: 1,
                stagger: 0.09,
            }, '+=0.05');

            // 3. the word enlarges and splashes across the screen
            tl.set(stage, { transformOrigin: `${(FOCUS.x / IMG_W) * 100}% ${(FOCUS.y / IMG_H) * 100}%` }, '+=0.1')
                .to(stage, { scale: zoom, duration: 1.1, ease: 'expo.in' })
                .to(fill, { opacity: 1, duration: 0.25, ease: 'none' }, '-=0.3');

            // 4. the green screen slides away top to bottom, revealing the home page
            tl.to(intro, { yPercent: 100, duration: 0.85, ease: 'expo.inOut' }, '+=0.05');

            // The overlay is aria-hidden, so keyboard users skip with Esc rather than a focusable button
            const onKey = (e) => { if (e.key === 'Escape') tl.progress(1); };
            skip.addEventListener('click', () => tl.progress(1), { once: true });
            window.addEventListener('keydown', onKey);
            tl.eventCallback('onComplete', () => {
                window.removeEventListener('keydown', onKey);
                finish();
            });
        };

        // Wait for the artwork so it doesn't pop in half-loaded
        if (img.complete && img.naturalWidth) start();
        else {
            img.addEventListener('load', start, { once: true });
            img.addEventListener('error', finish, { once: true });
        }
    });
}
