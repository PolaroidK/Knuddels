// Eigenes Stylesheet einsetzen.
const photoStyles = /*__BROWSER_SCRIPTS_PHOTO_CSS__*/ "";

export function addStyles() {
    document.querySelector('#polaroid-photo-style')?.remove();
    const style = document.createElement('style'); style.id = 'polaroid-photo-style';
    style.textContent = photoStyles;
    document.head.append(style);
}
