// Name splash timeline (Web Animations API, GPU transform & opacity only):
// 0-220ms:     empty #C6FEFF screen
// 220-1090ms:  letters rise smoothly from the bottom in a single unbroken wave (s -> i)
// 1090-1370ms: brief hold on centered "smriti"
// 1370-1770ms: letters explode to bold tilted non-overlapping 2x3 positions
// 1920-2640ms: expanded letters drop downward first (720ms)
// 2280-2800ms: halfway through the letters' drop, the #C6FEFF bg panel drops top-to-bottom

const ASSET_URLS = [
    'assets/img/s.png',
    'assets/img/m.png',
    'assets/img/r.png',
    'assets/img/i.png',
    'assets/img/t.png',
];

const FADE_START = 220;
const FADE_STAGGER = 70;
const FADE_DURATION = 520;
const EXPLODE_START = 1370;
const EXPLODE_DELAYS = [0, 70, 20, 80, 30, 55];
// Left/right tilts for each letter: s, m, r (top row) and i, t, i (bottom row)
const EXPLODE_ROTATIONS = [-16, 11, -15, 24, -15, -24];
// Extra horizontal bold factor so narrower letters expand into available space without overlapping
const BOLD_X = [1.12, 1.04, 1.12, 1.28, 1.16, 1.28];
const DRIP_START = 1920;
const DRIP_DURATION = 720;
const DRIP_DELAYS = [45, 85, 30, 0, 20, 10];
const DRIP_DIST_VH = [0.52, 0.44, 0.56, 0.64, 0.58, 0.66];
const DRIP_ROTATIONS = [-21, 15, -20, 28, -19, -28];
const REVEAL_START = DRIP_START + DRIP_DURATION / 2;
const REVEAL_DURATION = 520;

// Visible opaque glyph fraction inside each PNG box (measured from assets/img/*.png)
const VISIBLE_RATIO = [
    { w: 0.826, h: 0.794 }, // s
    { w: 0.945, h: 0.801 }, // m
    { w: 0.899, h: 0.776 }, // r
    { w: 0.418, h: 0.779 }, // i1
    { w: 0.805, h: 0.891 }, // t
    { w: 0.418, h: 0.779 }, // i2
];

function preloadLetterAssets(urls) {
    return Promise.all(
        urls.map(
            (src) =>
                new Promise((resolve, reject) => {
                    const img = new Image();
                    img.onload = () => {
                        if (typeof img.decode === 'function') {
                            img.decode().then(resolve, resolve);
                        } else {
                            resolve();
                        }
                    };
                    img.onerror = () => reject(new Error(`Failed to load ${src}`));
                    img.src = src;
                })
        )
    );
}

export function playIntro({ signal, registerCleanup, onReplayStart, onReplayEnd } = {}) {
    const root = document.documentElement;
    const intro = document.querySelector('.intro');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!intro || reduceMotion) {
        if (intro) intro.style.display = 'none';
        root.classList.remove('is-intro', 'is-intro-active');
        return Promise.resolve();
    }

    const letters = Array.from(intro.querySelectorAll('.intro__letter'));
    const stage = intro.querySelector('.intro__stage');
    if (!stage || letters.length !== 6) {
        intro.style.display = 'none';
        root.classList.remove('is-intro', 'is-intro-active');
        return Promise.resolve();
    }

    // Scripts arrived in time, so the CSS failsafe is no longer needed
    intro.style.animation = 'none';

    let isPlaying = false;
    let activeAnims = [];
    let onKey = null;
    let onReplayClick = null;
    let assetsReady = null;

    const cancelActive = () => {
        for (const anim of activeAnims) {
            try { anim.cancel(); } catch {}
        }
        activeAnims = [];
        if (onKey) {
            window.removeEventListener('keydown', onKey);
            onKey = null;
        }
    };

    const runSequence = () => {
        if (isPlaying || signal?.aborted) return Promise.resolve();
        isPlaying = true;

        // Reset cover and letter inline state before measuring
        cancelActive();
        intro.style.display = 'grid';
        intro.style.transform = '';
        root.classList.add('is-intro', 'is-intro-active');
        for (const el of letters) {
            el.style.opacity = '';
            el.style.filter = '';
            el.style.transform = '';
        }

        if (!assetsReady) {
            const domDecodes = letters.map((el) => {
                const img = el.querySelector('img');
                return img && typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
            });
            assetsReady = Promise.all([preloadLetterAssets(ASSET_URLS).catch(() => {}), ...domDecodes]);
        }

        return assetsReady.then(
            () =>
                new Promise((resolve) => {
                    let settled = false;
                    const settle = () => {
                        if (settled) return;
                        settled = true;
                        isPlaying = false;
                        signal?.removeEventListener('abort', settle);
                        intro.style.display = 'none';
                        cancelActive();
                        root.classList.remove('is-intro', 'is-intro-active');
                        resolve();
                    };

                    if (signal?.aborted) {
                        settle();
                        return;
                    }
                    signal?.addEventListener('abort', settle, { once: true });

                    // Wait two animation frames so frame 0 paints cleanly before the timeline clock starts
                    requestAnimationFrame(() => {
                        requestAnimationFrame(() => {
                            if (settled || signal?.aborted || !isPlaying) {
                                settle();
                                return;
                            }

                            const vw = window.innerWidth;
                            const vh = window.innerHeight;
                            const stageRect = stage.getBoundingClientRect();
                            const baseRects = letters.map((el) => el.getBoundingClientRect());

                            // Compute per-row scale and non-overlapping rotated placements:
                            // s, m, r across the top; i, t, i across the bottom, bold & tilted left/right
                            const metrics = baseRects.map((r, i) => {
                                const visW = r.width * VISIBLE_RATIO[i].w * BOLD_X[i];
                                const visH = r.height * VISIBLE_RATIO[i].h;
                                const rot = EXPLODE_ROTATIONS[i];
                                const rad = (Math.abs(rot) * Math.PI) / 180;
                                const rw = visW * Math.cos(rad) + visH * Math.sin(rad);
                                const rh = visW * Math.sin(rad) + visH * Math.cos(rad);
                                return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, rot, rw, rh };
                            });

                            const bleedX = vw * 0.11;
                            const gapMin = vw * 0.018;
                            const availW = vw + bleedX * 2 - gapMin * 2;

                            const topSumW = metrics[0].rw + metrics[1].rw + metrics[2].rw;
                            const botSumW = metrics[3].rw + metrics[4].rw + metrics[5].rw;
                            const maxTopH = Math.max(metrics[0].rh, metrics[1].rh, metrics[2].rh);
                            const maxBotH = Math.max(metrics[3].rh, metrics[4].rh, metrics[5].rh);

                            const topScale = Math.min(availW / topSumW, (vh * 0.80) / maxTopH);
                            const botScale = Math.min(availW / botSumW, (vh * 0.94) / maxBotH);

                            const topWs = [0, 1, 2].map((i) => metrics[i].rw * topScale);
                            const topHs = [0, 1, 2].map((i) => metrics[i].rh * topScale);
                            const topGap = (vw + bleedX * 2 - (topWs[0] + topWs[1] + topWs[2])) / 2;
                            const topXs = [
                                -bleedX + topWs[0] / 2,
                                -bleedX + topWs[0] + topGap + topWs[1] / 2,
                                vw + bleedX - topWs[2] / 2,
                            ];

                            const botWs = [3, 4, 5].map((i) => metrics[i].rw * botScale);
                            const botHs = [3, 4, 5].map((i) => metrics[i].rh * botScale);
                            const botGap = (vw + bleedX * 2 - (botWs[0] + botWs[1] + botWs[2])) / 2;
                            const botXs = [
                                -bleedX + botWs[0] / 2,
                                -bleedX + botWs[0] + botGap + botWs[1] / 2,
                                vw + bleedX - botWs[2] / 2,
                            ];

                            const topBottomEdge = vh * 0.485;
                            const botTopEdge = vh * 0.515;

                            const explodeGeom = metrics.map((m, i) => {
                                const isTop = i < 3;
                                const col = isTop ? i : i - 3;
                                const scale = isTop ? topScale : botScale;
                                const targetX = isTop ? topXs[col] : botXs[col];
                                const h = isTop ? topHs[col] : botHs[col];
                                const targetY = isTop
                                    ? Math.min(topBottomEdge - h / 2, -vh * 0.08 + h / 2)
                                    : Math.max(botTopEdge + h / 2, vh * 1.08 - h / 2);
                                return {
                                    dx: targetX - m.cx,
                                    dy: targetY - m.cy,
                                    rot: m.rot,
                                    sx: scale * BOLD_X[i],
                                    sy: scale,
                                    dripY: vh * DRIP_DIST_VH[i],
                                    dripRot: DRIP_ROTATIONS[i],
                                };
                            });

                            onKey = (e) => {
                                if (e.key === 'Escape') settle();
                            };
                            window.addEventListener('keydown', onKey);

                            // Smooth single-curve bottom-up wave entrance (no intermediate velocity stops)
                            const risePx = Math.max(42, Math.round(stageRect.height * 0.6));

                            letters.forEach((el, i) => {
                                const fadeDelay = FADE_START + i * FADE_STAGGER;

                                const opacityAnim = el.animate(
                                    [{ opacity: 0 }, { opacity: 1 }],
                                    {
                                        delay: fadeDelay,
                                        duration: 240,
                                        easing: 'ease-out',
                                        fill: 'both',
                                    }
                                );
                                activeAnims.push(opacityAnim);

                                const waveAnim = el.animate(
                                    [
                                        {
                                            transform: `translate(0px, ${risePx}px) rotate(0deg) scale(0.88, 0.88)`,
                                        },
                                        {
                                            transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
                                        },
                                    ],
                                    {
                                        delay: fadeDelay,
                                        duration: FADE_DURATION,
                                        easing: 'cubic-bezier(0.22, 1.32, 0.36, 1)',
                                        fill: 'both',
                                    }
                                );
                                activeAnims.push(waveAnim);

                                // EXPLODE (same transform order: translate, rotate, scale)
                                const g = explodeGeom[i];

                                const explodeAnim = el.animate(
                                    [
                                        {
                                            transform: 'translate(0px, 0px) rotate(0deg) scale(1, 1)',
                                        },
                                        {
                                            transform: `translate(${g.dx}px, ${g.dy}px) rotate(${g.rot}deg) scale(${g.sx}, ${g.sy})`,
                                        },
                                    ],
                                    {
                                        delay: EXPLODE_START + EXPLODE_DELAYS[i],
                                        duration: 320,
                                        easing: 'cubic-bezier(0.7, 0, 0.2, 1)',
                                        fill: 'forwards',
                                    }
                                );
                                activeAnims.push(explodeAnim);

                                // DROP: expanded letters drop downward first before the background follows
                                const dripAnim = el.animate(
                                    [
                                        {
                                            transform: `translate(${g.dx}px, ${g.dy}px) rotate(${g.rot}deg) scale(${g.sx}, ${g.sy})`,
                                        },
                                        {
                                            transform: `translate(${g.dx}px, ${g.dy + g.dripY}px) rotate(${g.dripRot}deg) scale(${g.sx * 0.97}, ${g.sy * 1.08})`,
                                        },
                                    ],
                                    {
                                        delay: DRIP_START + DRIP_DELAYS[i],
                                        duration: DRIP_DURATION,
                                        easing: 'cubic-bezier(0.32, 0, 0.78, 0.35)',
                                        fill: 'forwards',
                                    }
                                );
                                activeAnims.push(dripAnim);
                            });

                            // REVEAL: halfway through the letters' drop, the #C6FEFF background drops top-to-bottom
                            const revealAnim = intro.animate(
                                [
                                    { transform: 'translateY(0%)' },
                                    { transform: 'translateY(100%)' },
                                ],
                                {
                                    delay: REVEAL_START,
                                    duration: REVEAL_DURATION,
                                    easing: 'cubic-bezier(0.45, 0.05, 0.55, 0.95)',
                                    fill: 'forwards',
                                }
                            );
                            activeAnims.push(revealAnim);

                            revealAnim.finished.then(settle, settle);
                        });
                    });
                })
        );
    };

    // Clicking non-interactive parts of the page replays the intro
    onReplayClick = (e) => {
        if (isPlaying || signal?.aborted) return;
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        if (e.target.closest('a, button, input, textarea, select, label, video, [role="button"], .music, .site-header')) {
            return;
        }
        onReplayStart?.();
        runSequence().then(() => {
            if (!signal?.aborted) onReplayEnd?.();
        });
    };
    document.addEventListener('click', onReplayClick, { signal });

    registerCleanup?.(() => {
        isPlaying = false;
        cancelActive();
        if (onReplayClick) {
            document.removeEventListener('click', onReplayClick);
            onReplayClick = null;
        }
        intro.style.display = 'none';
        root.classList.remove('is-intro', 'is-intro-active');
    });

    if (!root.classList.contains('is-intro')) {
        intro.style.display = 'none';
        return Promise.resolve();
    }

    return runSequence();
}
