// Bildadressen, Nick und Alter aus den Seitenangaben lesen.
export function photoUrl(value, base) {
    if (!value?.trim()) throw new Error('Die Bildadresse fehlt.');
    let url;
    try { url = new URL(value, base); } catch { throw new Error('Die Bildadresse ist nicht verwendbar.'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Die Bildadresse ist nicht verwendbar.');
    return url.href;
}

export function largerPhotoUrl(value, base) {
    const url = new URL(photoUrl(value, base));
    url.pathname = url.pathname.replace(/pro0l4(?=\.[^/]+$|$)/, 'pro0vl')
        .replace(/(?<!v)[ml](\d+p)?(?=\.[^/.]+$|$)/, 'vl$1');
    return url.href;
}

export function photoAge(value) {
    const match = String(value || '').match(/\([^(),]*,\s*(\d{1,3})(?:\s*Jahre)?\s*\)\s*$/);
    const age = match ? Number(match[1]) : null;
    return age > 0 && age <= 120 ? age : null;
}

export function photoNick(value) {
    return String(value || '').replace(/\s*\((?:männlich|weiblich|divers|m|w|d)(?:,\s*[^()]*)?\)\s*$/i, '').trim();
}
