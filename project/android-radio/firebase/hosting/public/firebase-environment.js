const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(location.hostname);
// Die redaktionelle Pflege ist für PC-Browser mit Maus oder Trackpad vorgesehen.
export const allowsBrowserEditing = matchMedia('(hover: hover) and (pointer: fine)').matches;
const emulatorMode = new URLSearchParams(location.search).get("firebase");
const chartsEmulator = emulatorMode === "charts-emulator";
export const usesFirebaseEmulator = loopback && location.protocol === "http:" && ["emulator", "charts-emulator"].includes(emulatorMode);
export const usesProductionPreview = loopback && location.protocol === "http:" &&
  new URLSearchParams(location.search).get("firebase") === "live";
export const emulatorProject = chartsEmulator ? "demo-radio-mischwerk-charts" : "demo-radio-mischwerk-team";
export const emulatorBucket = emulatorProject + ".appspot.com";
export const emulatorPorts = chartsEmulator ? { auth: 19209, functions: 15201, firestore: 18209 } : { auth: 19109, functions: 15101, firestore: 18109 };
