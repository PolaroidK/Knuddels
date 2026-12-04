// Eigenes Stylesheet einsetzen und bei Entfernung durch die Seite wiederherstellen.
const emsStyles = /*__BROWSER_SCRIPTS_EMS_CSS__*/ "";

export function createStyleKeeper() {
    $('#polaroid-ems-bahnschrift, #polaroid-ems-style').remove();
    const style = $('<style id="polaroid-ems-style">').text(emsStyles).appendTo('head')[0];
    const observer = new MutationObserver(() => {
        if (!style.isConnected) document.head.append(style);
        if (style.textContent !== emsStyles) style.textContent = emsStyles;
    });
    const keeper = {
        start: () => observer.observe(document.head, { childList: true, subtree: true, characterData: true }),
        stop: () => observer.disconnect()
    };
    keeper.start();
    return keeper;
}
