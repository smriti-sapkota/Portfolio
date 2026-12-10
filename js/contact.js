import { initMessageForm } from './message.js';
import { initDino } from './dino.js';
import { initDinoGame } from './dino-game.js';
import { getPageSignal } from './router.js';

function initCopyButtons() {
    document.querySelectorAll('[data-copy]').forEach((button) => {
        if (button.dataset.copyBound) return;
        button.dataset.copyBound = '1';
        const status = button.parentElement.querySelector('.copy-status');
        button.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(button.dataset.copy);
                if (status) status.textContent = 'copied! ♡';
            } catch {
                if (status) status.textContent = 'press ctrl+c to copy';
            }
            setTimeout(() => { if (status) status.textContent = ''; }, 2200);
        });
    });
}

export function initContact(signal) {
    initCopyButtons();
    initMessageForm();
    initDino(signal);
    initDinoGame(signal);
}

initContact(getPageSignal());
