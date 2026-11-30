// Größere Bildvarianten und Kennung des konkret angezeigten Bildes.
import { largerPhotoUrl, photoUrl } from './photo-data.mjs';

export function imageIdentity(image, albumControl) {
    return [location.href, image.getAttribute('src'), image.getAttribute('srcset'), image.currentSrc || image.src,
        albumControl ? image.getAttribute('alt') : '', albumControl ? image.closest('a')?.getAttribute('href') : ''].join('\n');
}

export function imageUrls(image, albumControl) {
    let value = image.dataset.photoVariantSrc === image.getAttribute('src') ? image.dataset.photoOriginalSrc : image.getAttribute('src');
    if (albumControl) {
        const candidate = [image.getAttribute('alt'), image.closest('a')?.getAttribute('href')].find(item => item && /\.(?:jpe?g|png|webp|gif)(?:[?#]|$)|pro0[mlv]/i.test(item));
        if (candidate) value = candidate;
    }
    const original = photoUrl(value, document.baseURI);
    return { original, preferred: largerPhotoUrl(original, document.baseURI) };
}

export function enhanceUrls(path) {
    for (const link of document.querySelectorAll('a[href]')) {
        if (!/Google|Yandex/i.test(link.textContent)) continue;
        try {
            const outer = new URL(link.getAttribute('href'), document.baseURI);
            let changed = false;
            for (const [key, value] of outer.searchParams) {
                if (!/\.(?:jpe?g|png|webp|gif)(?:[?#]|$)|pro0l/i.test(value)) continue;
                const larger = largerPhotoUrl(value, document.baseURI);
                if (larger !== value) { outer.searchParams.set(key, larger); changed = true; }
            }
            if (changed) link.href = outer.href;
        } catch { /* Unbekannte Suchlinks unverändert erhalten. */ }
    }
    if (path !== 'photos-profile.html') for (const image of document.querySelectorAll('img[src]')) {
        try {
            const url = new URL(photoUrl(image.getAttribute('src'), document.baseURI));
            const next = url.pathname.replace(/pro0l4?(?=\.[^/]+$|$)/, 'pro0vl');
            if (next !== url.pathname) {
                const original = image.getAttribute('src'); url.pathname = next;
                if (image.dataset.photoVariantFailed === url.href) continue;
                image.dataset.photoOriginalSrc = original; image.dataset.photoVariantSrc = url.href;
                image.src = url.href;
            }
        } catch { /* Ein unbrauchbares Bild blockiert die übrige Seite nicht. */ }
    }
}

// Nicht verfügbare größere Variante auf das Original zurücksetzen.
export function restoreOriginal(image) {
    if (!image.matches?.('img') || !image.dataset.photoOriginalSrc || image.getAttribute('src') !== image.dataset.photoVariantSrc) return false;
    image.dataset.photoVariantFailed = image.dataset.photoVariantSrc;
    image.src = photoUrl(image.dataset.photoOriginalSrc, document.baseURI);
    return true;
}
