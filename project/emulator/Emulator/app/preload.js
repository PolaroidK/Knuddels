const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktopEmulator', {
    apps: function() { return ipcRenderer.invoke('desktop:apps'); },
    activeApp: function() { return ipcRenderer.invoke('desktop:active-app'); },
    switchApp: function(alias) { return ipcRenderer.invoke('desktop:switch-app', alias); },
    openCapabilities: function() { return ipcRenderer.invoke('desktop:open-capabilities'); },
    onServerError: function(callback) { ipcRenderer.on('desktop:server-error', function(event, message) { callback(message); }); }
});
