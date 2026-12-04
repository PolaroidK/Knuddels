import { emulatorProject, emulatorPorts } from "./firebase-environment.js";

export const isLocalPreview = location.protocol === "file:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
export const isFirebaseEmulator = isLocalPreview && ["emulator", "charts-emulator"].includes(new URLSearchParams(location.search).get("firebase"));
export const isProductionPreview = isLocalPreview && new URLSearchParams(location.search).get("firebase") === "live";
export const statusUrl = isFirebaseEmulator
  ? "http://127.0.0.1:" + emulatorPorts.functions + "/" + emulatorProject + "/europe-west3/getPublicStationState"
  : isLocalPreview
  ? "https://europe-west3-radio-mischwerk.cloudfunctions.net/getPublicStationState"
  : "/api/station-state";
export const historyUrl = "https://mischwerk.spcast.eu:9000/sp/cache/history/history.json";
export const broadcastModeUrl = "https://mischwerk.sp.radio.fm/scripts/whoIsLive.php";
