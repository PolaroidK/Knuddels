// Kurzer Hinweis am Bildschirmrand.
export function removeNotice() {
    document.querySelector('.photo-notice')?.remove();
}

export function showNotice(text, timers) {
    removeNotice();
    const node = document.createElement('div'); node.className = 'photo-notice'; node.setAttribute('role', 'status'); node.textContent = text; document.body.append(node);
    const timer = setTimeout(() => { node.remove(); timers.delete(timer); }, 4500); timers.add(timer);
}
