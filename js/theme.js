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
        document.documentElement.dataset.theme = current;
        btn.classList.toggle('is-dark', isDark);
        btn.setAttribute('aria-pressed', String(isDark));
        const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
        btn.setAttribute('aria-label', label);
        btn.title = label;
        owlWrap.hidden = !isDark;
        if (!isDark) {
            owlWrap.classList.remove('is-speaking', 'is-hop');
        }
        syncMeta();
    }

    function mountControls() {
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
