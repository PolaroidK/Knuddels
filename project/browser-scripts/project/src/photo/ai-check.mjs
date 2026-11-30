// KI-Prüfung über die festgelegten Vermittler abrufen und streng auswerten.
import { abortError } from './abort.mjs';

const PROXIES = ['https://proxy.hovida.de/?', 'https://proxy.mein-chatserver.de/?',
    'https://quizgame.bplaced.net/proxy/index.php?url=', 'https://hproxy.kntools.de/moderate?url='];
const API_ENDPOINT = 'https://plugin.hivemoderation.com/api/v1/image/ai_detection';
const REQUEST_TIMEOUT = 12000;

export function parsePhotoScore(data) {
    const matches = Array.isArray(data?.data?.classes) ? data.data.classes.filter(item => item?.class === 'ai_generated') : [];
    if (matches.length !== 1 || typeof matches[0].score !== 'number' || !Number.isFinite(matches[0].score) || matches[0].score < 0 || matches[0].score > 1)
        throw new Error('Der Prüfdienst hat keinen gültigen KI-Prüfwert geliefert.');
    return matches[0].score;
}

export async function fetchPhotoResource(url, { signal, body, mode, timeout = REQUEST_TIMEOUT }) {
    if (signal?.aborted) throw abortError();
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel, { once: true });
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const response = await fetch(url, { method: body ? 'POST' : 'GET', body, signal: controller.signal });
        if (!response.ok) throw new Error('Abruf fehlgeschlagen.');
        const result = mode === 'json' ? await response.json() : await response.blob();
        if (signal?.aborted) throw abortError();
        if (controller.signal.aborted) throw new Error('Zeitlimit überschritten.');
        return result;
    } catch (error) {
        if (signal?.aborted) throw abortError();
        throw error;
    } finally {
        clearTimeout(timer); signal?.removeEventListener('abort', cancel);
    }
}

export async function checkPhotoImage(urls, signal, onRetry) {
    let blob;
    for (const url of [...new Set([urls.preferred, urls.original])]) {
        try {
            blob = await fetchPhotoResource(url, { signal, mode: 'blob' });
            if (!blob.size || (blob.type && !/^image\/|^application\/octet-stream$/i.test(blob.type))) throw new Error('Keine lesbare Bilddatei.');
            break;
        } catch (error) { if (signal.aborted) throw abortError(); blob = null; }
    }
    if (!blob) throw Object.assign(new Error('Das Ausgangsbild konnte nicht geladen werden. Bitte die Bildadresse prüfen und erneut versuchen.'), { kind: 'image' });
    for (let index = 0; index < PROXIES.length; index++) {
        if (signal.aborted) throw abortError();
        if (index) onRetry();
        const form = new FormData();
        form.append('media', new File([blob], 'photo-check', { type: blob.type || 'application/octet-stream' }));
        form.append('request_id', crypto.randomUUID());
        try {
            const data = await fetchPhotoResource(PROXIES[index] + API_ENDPOINT, { signal, body: form, mode: 'json' });
            return parsePhotoScore(data);
        } catch (error) { if (signal.aborted) throw abortError(); }
    }
    throw Object.assign(new Error('Der Prüfdienst ist nicht erreichbar oder liefert ungültige Antworten. Erneut prüfen.'), { kind: 'service' });
}
