// Global persistent Dark Mode controller across all pages and soft navigations.
// Uses moon.png for the persistent theme toggle and wakes owl.png in night mode.
const GLOBAL_KEY = '__portfolioTheme';
const STORAGE_KEY = 'portfolio-theme';
const DARK_THEME_COLOR = '#120B24';
const base = new URL('../', import.meta.url).href;

function readSavedTheme() {
    try {
        return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
        return 'light';
    }
}

function saveTheme(theme) {
    try {
        localStorage.setItem(STORAGE_KEY, theme);
    } catch {}
}

export function initTheme() {
    if (window[GLOBAL_KEY]) {
        window[GLOBAL_KEY].ensureMounted();
        window[GLOBAL_KEY].syncMeta();
        return window[GLOBAL_KEY];
    }

    let current = document.documentElement.dataset.theme === 'dark' ? 'dark' : readSavedTheme();
    document.documentElement.dataset.theme = current;

    // Theme toggle button with moon.png
    const btn = document.createElement('button');
    btn.className = 'theme-btn';
    btn.type = 'button';
    btn.innerHTML = `<img class="theme-btn__moon" src="${base}assets/img/pixel_art/moon.png" alt="" width="466" height="431" decoding="async">`;

    // Persistent dark-mode video backdrop (dual players for seamless crossfade looping)
    const darkBg = document.createElement('div');
    darkBg.className = 'dark-bg';
    darkBg.setAttribute('aria-hidden', 'true');
    const videoSrc = `${base}assets/video/coolbg.mp4`;
    darkBg.innerHTML = `
        <video class="dark-bg__video is-active" src="${videoSrc}" muted playsinline preload="auto"></video>
        <video class="dark-bg__video is-standby" src="${videoSrc}" muted playsinline preload="auto"></video>
    `;
    const [videoA, videoB] = darkBg.querySelectorAll('.dark-bg__video');
    videoA.muted = true;
    videoB.muted = true;

    // Loop only within 0..13.8s so the dark tail after 14s is never shown
    const LOOP_END_SEC = 13.8;
    const CROSSFADE_SEC = 1.2;
    let activeVid = videoA;
    let standbyVid = videoB;
    let fadeRaf = null;
    let fadeStart = 0;
    let fading = false;

    function stopFade() {
        if (fadeRaf) {
            cancelAnimationFrame(fadeRaf);
            fadeRaf = null;
        }
        fading = false;
    }

    function resetVideos() {
        stopFade();
        activeVid = videoA;
        standbyVid = videoB;
        try { videoA.currentTime = 0; } catch {}
        try { videoB.currentTime = 0; } catch {}
        videoA.className = 'dark-bg__video is-active';
        videoB.className = 'dark-bg__video is-standby';
        videoA.style.opacity = '1';
        videoB.style.opacity = '0';
    }

    function completeSwap() {
        stopFade();
        const prev = activeVid;
        activeVid = standbyVid;
        standbyVid = prev;

        activeVid.className = 'dark-bg__video is-active';
        activeVid.style.opacity = '1';

        standbyVid.pause();
        try { standbyVid.currentTime = 0; } catch {}
        standbyVid.className = 'dark-bg__video is-standby';
        standbyVid.style.opacity = '0';
    }

    function startCrossfade() {
        if (fading || current !== 'dark') return;
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduceMotion) return;

        fading = true;
        try { standbyVid.currentTime = 0; } catch {}
        standbyVid.style.opacity = '0';
        standbyVid.play().catch(() => {});
        fadeStart = performance.now();
        const fadeMs = 1000;

        const step = (now) => {
            if (!fading || current !== 'dark') return;
            if (standbyVid.readyState < 2) {
                if (activeVid.currentTime >= LOOP_END_SEC) {
                    completeSwap();
                    return;
                }
                fadeStart = now;
                fadeRaf = requestAnimationFrame(step);
                return;
            }
            const t = Math.min(1, (now - fadeStart) / fadeMs);
            standbyVid.style.opacity = t.toFixed(3);
            if (t >= 1 || activeVid.currentTime >= 13.95) {
                completeSwap();
            } else {
                fadeRaf = requestAnimationFrame(step);
            }
        };
        fadeRaf = requestAnimationFrame(step);
    }

    function onTimeUpdate(e) {
        if (e.currentTarget !== activeVid || current !== 'dark') return;
        const limit = Number.isFinite(activeVid.duration) ? Math.min(LOOP_END_SEC, activeVid.duration) : LOOP_END_SEC;
        if (!fading && activeVid.currentTime >= limit) {
            try { standbyVid.currentTime = 0; } catch {}
            standbyVid.play().catch(() => {});
            completeSwap();
            return;
        }
        if (!fading && activeVid.currentTime >= limit - CROSSFADE_SEC) {
            startCrossfade();
        }
    }

    function onVideoEnded(e) {
        if (e.currentTarget !== activeVid || current !== 'dark') return;
        if (fading) {
            completeSwap();
        } else {
            try { standbyVid.currentTime = 0; } catch {}
            standbyVid.play().catch(() => {});
            completeSwap();
        }
    }

    [videoA, videoB].forEach((vid) => {
        vid.addEventListener('timeupdate', onTimeUpdate);
        vid.addEventListener('ended', onVideoEnded);
    });

    // Cute night owl companion (revealed in dark mode)
    const owlWrap = document.createElement('div');
    owlWrap.className = 'night-owl';
    owlWrap.innerHTML = `
        <span class="night-owl__bubble" role="status" aria-live="polite">hoo~ coding late? ♡</span>
        <button class="night-owl__btn" type="button" aria-label="Night owl companion">
            <img src="${base}assets/img/pixel_art/owl.png" alt="" width="1037" height="1517" decoding="async">
        </button>
    `;

    let owlTimer = null;
    const owlBtn = owlWrap.querySelector('.night-owl__btn');
    owlBtn.addEventListener('click', () => {
        owlWrap.classList.add('is-speaking');
        owlWrap.classList.remove('is-hop');
        void owlWrap.offsetWidth;
        owlWrap.classList.add('is-hop');
        clearTimeout(owlTimer);
        owlTimer = setTimeout(() => owlWrap.classList.remove('is-speaking', 'is-hop'), 2600);
    });

    function syncMeta() {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
            if (current === 'dark') {
                if (!meta.dataset.lightContent) {
                    meta.dataset.lightContent = meta.content;
                }
                meta.content = DARK_THEME_COLOR;
            } else if (meta.dataset.lightContent) {
                meta.content = meta.dataset.lightContent;
            }
        }
        const schemeMeta = document.querySelector('meta[name="color-scheme"]');
        if (schemeMeta) {
            schemeMeta.content = current === 'dark' ? 'dark' : 'light';
        }
    }

    function syncUI() {
        const isDark = current === 'dark';
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.documentElement.dataset.theme = current;
        btn.classList.toggle('is-dark', isDark);
        btn.setAttribute('aria-pressed', String(isDark));
        const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
        btn.setAttribute('aria-label', label);
        btn.title = label;
        darkBg.hidden = !isDark;
        if (isDark && !reduceMotion) {
            activeVid.play().catch(() => {});
        } else {
            stopFade();
            videoA.pause();
            videoB.pause();
            if (!isDark) resetVideos();
        }
        owlWrap.hidden = !isDark;
        if (!isDark) {
            owlWrap.classList.remove('is-speaking', 'is-hop');
        }
        syncMeta();
    }

    function mountControls() {
        if (document.body && (!darkBg.isConnected || darkBg.parentElement !== document.body)) {
            document.body.prepend(darkBg);
        }

        const header = document.querySelector('.site-header');
        if (header) {
            btn.classList.remove('theme-btn--floating');
            if (btn.parentElement !== header) {
                header.appendChild(btn);
            }
        } else if (document.body) {
            btn.classList.add('theme-btn--floating');
            if (!btn.isConnected || btn.parentElement !== document.body) {
                document.body.appendChild(btn);
            }
        }

        if (document.body && (!owlWrap.isConnected || owlWrap.parentElement !== document.body)) {
            document.body.appendChild(owlWrap);
        }
    }

    function setTheme(next) {
        current = next === 'dark' ? 'dark' : 'light';
        saveTheme(current);
        syncUI();
    }

    btn.addEventListener('click', () => {
        setTheme(current === 'dark' ? 'light' : 'dark');
    });

    mountControls();
    syncUI();

    const api = {
        btn,
        owl: owlWrap,
        darkBg,
        getTheme: () => current,
        setTheme,
        toggle: () => setTheme(current === 'dark' ? 'light' : 'dark'),
        ensureMounted: () => {
            mountControls();
            syncUI();
        },
        syncMeta,
    };

    window[GLOBAL_KEY] = api;
    return api;
}
