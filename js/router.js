// Root-level soft navigation router so the persistent music player and its
// AudioContext stay mounted and uninterrupted across all portfolio page transitions.
import { initTheme } from './theme.js';
import { initMusic } from './music.js';
import { initFooter } from './footer.js';

const ROUTER_KEY = '__portfolioRouter';
const base = new URL('../', import.meta.url).href;
const basePath = new URL(base).pathname;

function isHomePath(pathname) {
    const rel = pathname.startsWith(basePath) ? pathname.slice(basePath.length) : pathname.replace(/^\/+/, '');
    return rel === '' || rel === 'index.html';
}

function isContactPath(pathname) {
    const rel = pathname.startsWith(basePath) ? pathname.slice(basePath.length) : pathname.replace(/^\/+/, '');
    return rel === 'contact.html';
}

function isHtmlPath(pathname) {
    return pathname.endsWith('/') || pathname.endsWith('.html') || !pathname.split('/').pop().includes('.');
}

function loadVendorScript(src) {
    return new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[data-vendor-src="${src}"]`);
        if (existing) {
            if (existing.dataset.loaded === 'true') return resolve();
            existing.addEventListener('load', resolve, { once: true });
            existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
            return;
        }
        const el = document.createElement('script');
        el.src = src;
        el.async = false;
        el.dataset.vendorSrc = src;
        el.addEventListener('load', () => {
            el.dataset.loaded = 'true';
            resolve();
        }, { once: true });
        el.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
        document.head.appendChild(el);
    });
}

async function ensureHomeVendors() {
    if (typeof window.gsap === 'undefined') {
        await loadVendorScript(`${base}assets/vendor/gsap.min.js`);
    }
    if (typeof window.ScrollTrigger === 'undefined') {
        await loadVendorScript(`${base}assets/vendor/ScrollTrigger.min.js`);
    }
    if (typeof window.Lenis === 'undefined') {
        await loadVendorScript(`${base}assets/vendor/lenis.min.js`);
    }
}

function initHeaderScrollHide(signal) {
    const header = document.querySelector('.site-header');
    if (!header) return;
    let lastY = window.scrollY;
    window.addEventListener('scroll', () => {
        const y = window.scrollY;
        const goingDown = y > lastY;
        const focusInside = header.contains(document.activeElement);
        header.classList.toggle('is-hidden', goingDown && y > 120 && !focusInside);
        lastY = y;
    }, { passive: true, signal });
    header.addEventListener('focusin', () => header.classList.remove('is-hidden'), { signal });
}

function ensureRouter() {
    if (window[ROUTER_KEY]) return window[ROUTER_KEY];

    let pageAbort = new AbortController();
    let cleanups = [];
    let currentKey = location.pathname + location.search;
    let navSeq = 0;

    function getPageSignal() {
        return pageAbort.signal;
    }

    function registerCleanup(fn) {
        if (typeof fn === 'function') cleanups.push(fn);
    }

    function teardownCurrentPage() {
        pageAbort.abort();
        pageAbort = new AbortController();

        const fns = cleanups;
        cleanups = [];
        for (const fn of fns) {
            try { fn(); } catch {}
        }

        if (typeof window.ScrollTrigger !== 'undefined') {
            window.ScrollTrigger.getAll().forEach((t) => t.kill());
        }
        document.documentElement.classList.remove('is-intro');
        document.querySelectorAll('.intro, [data-scroll-snake], .bfly, .trail').forEach((el) => el.remove());
    }

    function syncHead(incomingDoc) {
        document.title = incomingDoc.title;
        const nextTheme = incomingDoc.querySelector('meta[name="theme-color"]');
        let currTheme = document.querySelector('meta[name="theme-color"]');
        if (nextTheme) {
            if (!currTheme) {
                currTheme = document.createElement('meta');
                currTheme.name = 'theme-color';
                document.head.appendChild(currTheme);
            }
            currTheme.content = nextTheme.content;
            currTheme.dataset.lightContent = nextTheme.content;
        }
        const nextIcon = incomingDoc.querySelector('link[rel="icon"]');
        const currIcon = document.querySelector('link[rel="icon"]');
        if (nextIcon && currIcon) {
            currIcon.href = new URL(nextIcon.getAttribute('href'), location.href).href;
        }
    }

    function swapBodySections(incomingDoc) {
        const music = initMusic();
        const anchorBeforeMusic = () => music.btn.isConnected && music.btn.parentElement === document.body
            ? music.btn
            : null;

        // Ensure SVG sprite exists if incoming document includes one
        const incomingSprite = incomingDoc.querySelector('svg.sprite');
        if (incomingSprite && !document.querySelector('svg.sprite')) {
            document.body.insertBefore(document.importNode(incomingSprite, true), document.body.firstChild);
        }

        // Skip link
        const currSkip = document.querySelector('.skip-link');
        const nextSkip = incomingDoc.querySelector('.skip-link');
        if (nextSkip && !currSkip) {
            document.body.insertBefore(document.importNode(nextSkip, true), document.body.firstChild);
        } else if (!nextSkip && currSkip) {
            currSkip.remove();
        }

        // Header
        const currHeader = document.querySelector('.site-header');
        const nextHeader = incomingDoc.querySelector('.site-header');
        if (nextHeader) {
            const importedHeader = document.importNode(nextHeader, true);
            if (currHeader) currHeader.replaceWith(importedHeader);
            else document.body.insertBefore(importedHeader, anchorBeforeMusic());
        } else if (currHeader) {
            currHeader.remove();
        }

        // Main
        const currMain = document.querySelector('main');
        const nextMain = incomingDoc.querySelector('main');
        if (nextMain) {
            const importedMain = document.importNode(nextMain, true);
            if (currMain) currMain.replaceWith(importedMain);
            else document.body.insertBefore(importedMain, anchorBeforeMusic());
        }

        // Footer (inner pages inject their own via initFooter; home includes it in HTML)
        const currFooter = document.querySelector('.footer');
        const nextFooter = incomingDoc.querySelector('.footer');
        if (nextFooter) {
            const importedFooter = document.importNode(nextFooter, true);
            if (currFooter) currFooter.replaceWith(importedFooter);
            else document.body.insertBefore(importedFooter, anchorBeforeMusic());
        } else if (currFooter) {
            currFooter.remove();
        }

        music.ensureMounted();
        initTheme();
    }

    function scrollAfterNav(hash) {
        if (hash) {
            const target = document.getElementById(hash.slice(1));
            if (target) {
                target.scrollIntoView();
                return;
            }
        }
        window.scrollTo(0, 0);
    }

    async function mountPageForUrl(url) {
        const signal = getPageSignal();
        if (isHomePath(url.pathname)) {
            await ensureHomeVendors();
            if (signal.aborted) return;
            const { mountHome } = await import('./home.js');
            if (signal.aborted) return;
            mountHome({ skipIntro: true, signal, registerCleanup });
            return;
        }

        initFooter();
        initHeaderScrollHide(signal);
        if (isContactPath(url.pathname) || document.querySelector('.contact-grid, [data-dino], .message-form')) {
            const { initContact } = await import('./contact.js');
            if (signal.aborted) return;
            initContact(signal);
        }
    }

    async function navigate(targetHref, { push = true } = {}) {
        const seq = ++navSeq;
        const url = new URL(targetHref, location.href);

        let html;
        try {
            const res = await fetch(url.href, { credentials: 'same-origin' });
            const contentType = res.headers.get('content-type') || '';
            if (!res.ok || !contentType.includes('text/html')) {
                location.href = url.href;
                return;
            }
            html = await res.text();
        } catch {
            location.href = url.href;
            return;
        }

        if (seq !== navSeq) return;

        const incomingDoc = new DOMParser().parseFromString(html, 'text/html');
        if (!incomingDoc.querySelector('main')) {
            location.href = url.href;
            return;
        }

        teardownCurrentPage();

        if (push) {
            history.pushState({ path: url.pathname + url.search }, '', url.href);
        }
        currentKey = url.pathname + url.search;

        syncHead(incomingDoc);
        swapBodySections(incomingDoc);
        scrollAfterNav(url.hash);

        try {
            await mountPageForUrl(url);
        } catch (err) {
            console.warn('[router]', err);
        }
    }

    document.addEventListener('click', (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const link = e.target.closest('a[href]');
        if (!link) return;
        if (link.hasAttribute('download') || (link.target && link.target !== '_self')) return;

        let url;
        try {
            url = new URL(link.getAttribute('href'), location.href);
        } catch {
            return;
        }

        if (url.origin !== location.origin) return;
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
        if (!isHtmlPath(url.pathname)) return;
        if (url.pathname === location.pathname && url.search === location.search) return;

        e.preventDefault();
        navigate(url.href, { push: true });
    });

    window.addEventListener('popstate', () => {
        const nextKey = location.pathname + location.search;
        if (nextKey === currentKey) return;
        navigate(location.href, { push: false });
    });

    const api = { getPageSignal, registerCleanup, navigate, initHeaderScrollHide };
    window[ROUTER_KEY] = api;
    return api;
}

export function initRouter() {
    initTheme();
    initMusic();
    return ensureRouter();
}

export function getPageSignal() {
    return ensureRouter().getPageSignal();
}

export function registerCleanup(fn) {
    ensureRouter().registerCleanup(fn);
}

export function initInnerHeaderHide(signal) {
    ensureRouter().initHeaderScrollHide(signal);
}
