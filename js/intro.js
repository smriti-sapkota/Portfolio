// Name splash:
// 1. Individual letter PNGs ("s", "m", "r", "i", "t", "i") pop in with a staggered
//    wave-like GSAP bounce and stop cleanly in alignment (no extra swing).
// 2. Each letter scales up large and slams onto the screen as if colliding with it.
// 3. The letters drop slowly to the bottom of the screen, collide on top of one
//    another, and fall off below the viewport.
// 4. The intro layer wipes away top-to-bottom to reveal the homepage underneath.

const INITIAL_ROTATIONS = [-14, 10, -12, 14, -10, 15];
const GLYPH_ORIGINS = ['52% 51%', '52% 51%', '52% 53%', '53.5% 54%', '53% 50%', '53.5% 54%'];
// Alternating left/right tilts when letters slam onto the screen (s,m,r top; i,t,i bottom)
const SLAM_ROTATIONS = [-14, 10, -13, 13, -11, 14];
// Visible opaque glyph fraction inside each PNG bounding box (measured from assets/img/*.png)
const VISIBLE_RATIO = [
    { w: 0.826, h: 0.794 }, // s
    { w: 0.945, h: 0.801 }, // m
    { w: 0.899, h: 0.776 }, // r
    { w: 0.418, h: 0.779 }, // i1
    { w: 0.805, h: 0.891 }, // t
    { w: 0.418, h: 0.779 }, // i2
];

function waitForImages(images, { onReady, onError, signal }) {
    let settled = false;
    let remaining = 0;
    const cleanups = [];

    const tearDown = () => {
        for (const fn of cleanups) fn();
        cleanups.length = 0;
    };

    const doneOne = () => {
        if (settled || signal?.aborted) return;
        remaining -= 1;
        if (remaining <= 0) {
            settled = true;
            tearDown();
            onReady();
        }
    };

    const fail = () => {
        if (settled) return;
        settled = true;
        tearDown();
        onError();
    };

    for (const img of images) {
        if (img.complete && img.naturalWidth > 0) continue;
        remaining += 1;
        img.addEventListener('load', doneOne, { once: true });
        img.addEventListener('error', fail, { once: true });
        cleanups.push(() => {
            img.removeEventListener('load', doneOne);
            img.removeEventListener('error', fail);
        });
    }

    if (remaining === 0) {
        settled = true;
        onReady();
    }

    return tearDown;
}

export function playIntro({ signal, registerCleanup } = {}) {
    const root = document.documentElement;
    const intro = document.querySelector('.intro');
    if (!intro || !root.classList.contains('is-intro') || intro.dataset.played === 'true') {
        return Promise.resolve();
    }
    intro.dataset.played = 'true';

    // Scripts arrived in time, so the CSS failsafe is no longer needed
    intro.style.animation = 'none';
    root.classList.add('is-intro-active');

    const stage = intro.querySelector('.intro__stage');
    const letters = Array.from(intro.querySelectorAll('.intro__letter'));
    const skip = intro.querySelector('.intro__skip');

    if (!stage || !letters.length) {
        intro.remove();
        root.classList.remove('is-intro', 'is-intro-active');
        return Promise.resolve();
    }

    // Keep letters hidden until all PNGs load so they never flash un-animated
    gsap.set(letters, { opacity: 0 });

    return new Promise((resolve) => {
        let settled = false;
        let ctx = null;
        let onKey = null;
        let onSkipClick = null;
        let cancelImages = null;

        const finish = () => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve();
        };

        const cleanup = () => {
            signal?.removeEventListener('abort', finish);
            cancelImages?.();
            cancelImages = null;
            if (onKey) {
                window.removeEventListener('keydown', onKey);
                onKey = null;
            }
            if (onSkipClick && skip) {
                skip.removeEventListener('click', onSkipClick);
                onSkipClick = null;
            }
            intro.remove();
            if (ctx) {
                ctx.revert();
                ctx = null;
            }
            root.classList.remove('is-intro', 'is-intro-active');
        };

        const start = () => {
            if (settled || signal?.aborted) return;

            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const baseRects = letters.map((el) => el.getBoundingClientRect());
            const joltUp = Math.round(vh * 0.045);
            const joltDown = Math.round(vh * 0.032);

            // Compute rotated visible glyph dimensions so "s m r" (top) and "i t i" (bottom)
            // scale big enough to bleed past the borders without ever overlapping each other
            const baseMetrics = baseRects.map((r, i) => {
                const visW = r.width * VISIBLE_RATIO[i].w;
                const visH = r.height * VISIBLE_RATIO[i].h;
                const rot = SLAM_ROTATIONS[i];
                const rad = (Math.abs(rot) * Math.PI) / 180;
                const rw = visW * Math.cos(rad) + visH * Math.sin(rad);
                const rh = visW * Math.sin(rad) + visH * Math.cos(rad);
                return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, visH, rot, rw, rh };
            });

            const bleedX = vw * 0.07;
            const spanW = vw + bleedX * 2;
            const topSumW = baseMetrics[0].rw + baseMetrics[1].rw + baseMetrics[2].rw;
            const botSumW = baseMetrics[3].rw + baseMetrics[4].rw + baseMetrics[5].rw;
            const maxTopH = Math.max(baseMetrics[0].rh, baseMetrics[1].rh, baseMetrics[2].rh);
            const maxBotH = Math.max(baseMetrics[3].rh, baseMetrics[4].rh, baseMetrics[5].rh);

            // Reserve 1.06x headroom for the impact bounce so letters never overlap even at peak scale
            const topScale = Math.min((vw * 1.06) / topSumW, (vh * 0.58) / maxTopH);
            const botScale = Math.min((vw * 1.06) / botSumW, (vh * 0.58) / maxBotH);

            const topWidths = [0, 1, 2].map((i) => baseMetrics[i].rw * topScale);
            const topHeights = [0, 1, 2].map((i) => baseMetrics[i].rh * topScale);
            const botWidths = [3, 4, 5].map((i) => baseMetrics[i].rw * botScale);
            const botHeights = [3, 4, 5].map((i) => baseMetrics[i].rh * botScale);

            const topGap = (spanW - (topWidths[0] + topWidths[1] + topWidths[2])) / 2;
            const botGap = (spanW - (botWidths[0] + botWidths[1] + botWidths[2])) / 2;
            const topTargetXs = [
                -bleedX + topWidths[0] / 2,
                -bleedX + topWidths[0] + topGap + topWidths[1] / 2,
                vw + bleedX - topWidths[2] / 2,
            ];
            const botTargetXs = [
                -bleedX + botWidths[0] / 2,
                -bleedX + botWidths[0] + botGap + botWidths[1] / 2,
                vw + bleedX - botWidths[2] / 2,
            ];

            const topAnchorY = Math.min(-vh * 0.03, vh * 0.45 - Math.max(...topHeights));
            const botAnchorY = Math.max(vh * 1.03, vh * 0.55 + Math.max(...botHeights));

            const geom = baseMetrics.map((m, i) => {
                const isTopRow = i < 3;
                const col = isTopRow ? i : i - 3;
                const targetScale = isTopRow ? topScale : botScale;
                const targetX = isTopRow ? topTargetXs[col] : botTargetXs[col];
                const targetY = isTopRow
                    ? topAnchorY + topHeights[col] / 2
                    : botAnchorY - botHeights[col] / 2;

                const slamX = targetX - m.cx;
                const slamY = targetY - m.cy;

                const halfH = (m.visH * targetScale) * 0.5;
                // Bottom row (i, t, i) lands near bottom edge; top row (s, m, r) drops onto it
                const floorY = (isTopRow ? vh - halfH * 1.28 : vh - halfH * 0.66) - m.cy;
                const pileX = (vw * (0.24 + col * 0.26)) - m.cx;
                const fallOffY = vh - m.cy + halfH * 2.4 + 160;

                return { slamX, slamY, slamRot: m.rot, targetScale, floorY, pileX, fallOffY, isTopRow };
            });

            const bottomLetters = letters.filter((_, i) => !geom[i].isTopRow);
            const topLetters = letters.filter((_, i) => geom[i].isTopRow);
            const bottomIdx = (el) => letters.indexOf(el);
            const topIdx = (el) => letters.indexOf(el);

            ctx = gsap.context(() => {
                // Initial per-character states before the bouncy wave entrance
                gsap.set(letters, {
                    scale: 0,
                    yPercent: 45,
                    rotation: (i) => INITIAL_ROTATIONS[i % INITIAL_ROTATIONS.length],
                    opacity: 0,
                    transformOrigin: (i) => GLYPH_ORIGINS[i % GLYPH_ORIGINS.length],
                });

                // Sequence 1: slow, deliberate wave-like per-character bouncy pop-in; stops cleanly once aligned
                const popInTl = gsap.timeline();
                popInTl
                    .to(letters, {
                        scale: 1,
                        yPercent: 0,
                        rotation: 0,
                        duration: 1.05,
                        ease: 'back.out(2)',
                        stagger: 0.18,
                    })
                    .to(letters, {
                        opacity: 1,
                        duration: 0.42,
                        ease: 'power2.out',
                        stagger: 0.18,
                    }, 0);

                // Sequence 2: each letter rushes forward, grows giant, and slams onto the screen
                const collideTl = gsap.timeline();
                collideTl
                    .to(letters, {
                        x: (i) => geom[i].slamX,
                        y: (i) => geom[i].slamY,
                        rotation: (i) => geom[i].slamRot,
                        scale: (i) => geom[i].targetScale * 1.06,
                        duration: 0.44,
                        ease: 'power4.out',
                        stagger: { each: 0.035, from: 'center' },
                    })
                    .to(letters, {
                        scale: (i) => geom[i].targetScale,
                        duration: 0.18,
                        ease: 'back.out(2.2)',
                        stagger: { each: 0.035, from: 'center' },
                    }, '-=0.14');

                // Sequence 3: letters drop slowly to the bottom, collide on top of each other, then fall off
                const dropFallTl = gsap.timeline();
                dropFallTl
                    // Bottom row slides/drops down to the bottom edge of the screen
                    .to(bottomLetters, {
                        x: (_, el) => geom[bottomIdx(el)].pileX,
                        y: (_, el) => geom[bottomIdx(el)].floorY,
                        rotation: (idx) => [-7, 5, -9][idx % 3],
                        duration: 0.68,
                        ease: 'power2.in',
                        stagger: 0.05,
                    }, 0)
                    // Top row drops down right on top of the bottom row
                    .to(topLetters, {
                        x: (_, el) => geom[topIdx(el)].pileX,
                        y: (_, el) => geom[topIdx(el)].floorY,
                        rotation: (idx) => [-14, 9, 15][idx % 3],
                        duration: 0.72,
                        ease: 'power2.in',
                        stagger: 0.05,
                    }, 0.14)
                    // Collision jolt: top letters bounce slightly on impact and bottom letters compress/tilt
                    .to(topLetters, {
                        y: (_, el) => geom[topIdx(el)].floorY - joltUp,
                        rotation: (idx) => [-22, 14, 23][idx % 3],
                        duration: 0.14,
                        ease: 'power2.out',
                    }, 0.84)
                    .to(bottomLetters, {
                        y: (_, el) => geom[bottomIdx(el)].floorY + joltDown,
                        rotation: (idx) => [-15, 13, -18][idx % 3],
                        duration: 0.16,
                        ease: 'power2.out',
                    }, 0.84)
                    .to(topLetters, {
                        y: (_, el) => geom[topIdx(el)].floorY + 8,
                        duration: 0.18,
                        ease: 'power2.in',
                    }, 0.98)
                    // Pile collapses and all letters fall off the bottom of the screen
                    .to(bottomLetters, {
                        y: (_, el) => geom[bottomIdx(el)].fallOffY,
                        rotation: (idx) => [-32, 26, -35][idx % 3],
                        duration: 0.58,
                        ease: 'power2.in',
                        stagger: 0.04,
                    }, 1.2)
                    .to(topLetters, {
                        y: (_, el) => geom[topIdx(el)].fallOffY,
                        rotation: (idx) => [-38, 28, 40][idx % 3],
                        duration: 0.62,
                        ease: 'power2.in',
                        stagger: 0.04,
                    }, 1.26);

                // Sequence 4: top-to-bottom screen reveal after the letters fall away
                const revealTl = gsap.timeline();
                revealTl
                    .to(skip, {
                        opacity: 0,
                        pointerEvents: 'none',
                        duration: 0.15,
                        ease: 'power2.out',
                    }, 0)
                    .to(intro, {
                        yPercent: 100,
                        duration: 0.72,
                        ease: 'expo.inOut',
                    }, 0);

                // Master timeline coordinating all sequences cleanly
                const masterTl = gsap.timeline({ onComplete: finish });
                masterTl
                    .add(popInTl)
                    .add(collideTl, '+=0.38')
                    .add(dropFallTl, '+=0.26')
                    .add(revealTl, '-=0.12');

                // The overlay is aria-hidden, so keyboard users skip with Esc rather than a focusable button
                onKey = (e) => { if (e.key === 'Escape') masterTl.progress(1); };
                onSkipClick = () => masterTl.progress(1);
                skip?.addEventListener('click', onSkipClick, { once: true });
                window.addEventListener('keydown', onKey);
            }, intro);
        };

        if (signal?.aborted) {
            finish();
            return;
        }
        signal?.addEventListener('abort', finish, { once: true });
        registerCleanup?.(() => {
            if (!settled) {
                settled = true;
                cleanup();
            }
        });

        cancelImages = waitForImages(letters, { onReady: start, onError: finish, signal });
    });
}
