// Ablauf: Bilder erkennen, Aktionen zuordnen und bei Wechseln abbrechen.
import { markUnderage } from './age-marks.mjs';
import { checkPhotoImage } from './ai-check.mjs';
import { clearResult, createTools, showError, showScore } from './ai-view.mjs';
import { copyBot, ensureBotButton, selectFor } from './bot-macro.mjs';
import { enhanceUrls, imageIdentity, imageUrls, restoreOriginal } from './image-variants.mjs';
import { removeNotice, showNotice } from './notice.mjs';
import { addStyles } from './style.mjs';

export class PhotoAdministration {
    constructor() {
        this.states = new Map(); this.buttons = new WeakMap(); this.timers = new Set(); this.botCancels = new Set(); this.epoch = 0; this.disposed = false;
        this.path = location.pathname.split('/').at(-1);
        this.profileControl = this.path === 'photos-admin-profilecontrol.html';
        this.albumControl = this.path === 'photos-admin-albumcontrol.html';
        this.onClick = event => this.handleClick(event);
        this.onHash = () => this.refresh(true);
        this.onHide = () => this.pause();
        this.onShow = event => { if (event.persisted && !this.disposed) this.refresh(true); };
        this.onLoad = event => { if (event.target.matches?.('img')) this.refresh(); };
        this.onImageError = event => { if (restoreOriginal(event.target)) this.refresh(); };
        document.addEventListener('click', this.onClick, true);
        document.addEventListener('load', this.onLoad, true);
        document.addEventListener('error', this.onImageError, true);
        window.addEventListener('hashchange', this.onHash);
        window.addEventListener('popstate', this.onHash);
        window.addEventListener('pagehide', this.onHide);
        window.addEventListener('pageshow', this.onShow);
        addStyles();
        this.observer = new MutationObserver(records => {
            if (!records.some(record => record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some(node => node.nodeType === 1
                && (node.matches('img, .user-info, .detaildata, select') || node.querySelector('img, .user-info, .detaildata, select'))))) return;
            this.refresh();
        });
        this.refresh();
    }

    imageElements() {
        if (this.profileControl || this.path === 'photos-admin-profile.html') return document.querySelectorAll('.new_photo img.userimage');
        if (this.albumControl) return document.querySelectorAll('li.album_image:not(.upload_normal) img.userimage');
        if (this.path === 'photos-profile.html') return document.querySelectorAll('img.large');
        if (this.path === 'photos-photo.html') return document.querySelectorAll('.photosingleview img.albumimage');
        return [];
    }

    refresh(force = false) {
        if (this.disposed) return;
        this.observer.disconnect(); enhanceUrls(this.path);
        for (const [image, state] of this.states) if (!image.isConnected || !state.wrapper.contains(image)) {
            state.controller?.abort(); state.bot?.remove(); this.states.delete(image);
            if (!state.wrapper.querySelector('img')) state.wrapper.remove();
        }
        markUnderage(this.profileControl, this.albumControl);
        for (const image of this.imageElements()) {
            let state = this.states.get(image);
            if (!state) {
                let wrapper = image.parentElement;
                if (!wrapper.classList.contains('ai-image-wrapper')) {
                    wrapper = document.createElement('div'); wrapper.className = 'ai-image-wrapper'; image.before(wrapper); wrapper.append(image);
                }
                state = { image, wrapper, ...createTools(wrapper), revision: 0, key: '', controller: null };
                this.states.set(image, state); this.buttons.set(state.button, state);
            }
            if (force || state.key !== imageIdentity(image, this.albumControl)) this.reset(state);
            if (this.profileControl) {
                const cell = image.closest('.photo_cell_line');
                if (cell) { state.bot = ensureBotButton(cell); this.buttons.set(state.bot, state); }
            }
        }
        this.observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'alt', 'href'] });
    }

    reset(state) {
        state.controller?.abort(); state.revision++; state.key = imageIdentity(state.image, this.albumControl);
        clearResult(state);
    }

    current(state, revision) {
        return !this.disposed && state.image.isConnected && this.states.get(state.image) === state && state.revision === revision && state.key === imageIdentity(state.image, this.albumControl);
    }

    handleClick(event) {
        const button = event.target.closest('.ai-check-button, .photo-bot, .ai-info');
        if (button) {
            event.preventDefault(); event.stopImmediatePropagation();
            if (button.classList.contains('ai-info')) return;
            const state = this.buttons.get(button);
            if (!state || this.states.get(state.image) !== state || button.disabled) return;
            if (button.classList.contains('photo-bot') && button.closest('.photo_cell_line') !== state.image.closest('.photo_cell_line')) return;
            if (button.classList.contains('photo-bot')) this.startBot(state, button); else this.check(state);
            return;
        }
        const image = event.target.closest('img.userimage');
        if (!this.profileControl || !image) return;
        event.preventDefault(); event.stopImmediatePropagation();
        const select = selectFor(image);
        if (!select || !Array.from(select.options).some(option => option.value === 'Ok')) return;
        select.value = 'Ok';
        image.classList.add('photo-okay-feedback');
        const timer = setTimeout(() => { image.classList.remove('photo-okay-feedback'); this.timers.delete(timer); }, 500); this.timers.add(timer);
    }

    async check(state) {
        this.reset(state);
        const revision = state.revision, controller = new AbortController(); state.controller = controller;
        state.button.disabled = true; state.button.textContent = 'Prüfung läuft …';
        try {
            const urls = imageUrls(state.image, this.albumControl);
            const score = await checkPhotoImage(urls, controller.signal, () => { if (this.current(state, revision)) state.button.textContent = 'Prüfung wird wiederholt …'; });
            if (!this.current(state, revision)) return;
            showScore(state, score);
        } catch (error) {
            if (!this.current(state, revision) || controller.signal.aborted) return;
            showError(state, error);
        } finally {
            if (this.current(state, revision)) { state.button.disabled = false; state.button.textContent = 'Erneut prüfen'; }
        }
    }

    startBot(state, button) {
        const epoch = this.epoch;
        return copyBot(state, button, {
            identity: image => imageIdentity(image, this.albumControl),
            // Nach Verlassen der Seite gilt ein laufender Kopiervorgang nicht mehr.
            isCurrent: () => !this.disposed && epoch === this.epoch,
            timers: this.timers, cancels: this.botCancels, notice: text => showNotice(text, this.timers)
        });
    }

    pause() {
        this.epoch++;
        this.observer.disconnect();
        for (const state of this.states.values()) { this.reset(state); state.image.classList.remove('photo-okay-feedback'); }
        for (const cancel of this.botCancels) cancel(); this.botCancels.clear();
        document.querySelectorAll('.photo-bot').forEach(button => button.disabled = false);
        for (const timer of this.timers) clearTimeout(timer); this.timers.clear();
    }

    dispose() {
        this.pause(); this.disposed = true;
        document.removeEventListener('click', this.onClick, true);
        document.removeEventListener('load', this.onLoad, true);
        document.removeEventListener('error', this.onImageError, true);
        window.removeEventListener('hashchange', this.onHash); window.removeEventListener('popstate', this.onHash);
        window.removeEventListener('pagehide', this.onHide); window.removeEventListener('pageshow', this.onShow);
        removeNotice();
    }
}
