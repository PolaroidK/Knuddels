import { statusUrl, historyUrl, broadcastModeUrl } from "./homepage-environment.js";

async function fetchJson(url) {
  var response = await fetch(url, { cache: "no-store", mode: "cors", credentials: "omit", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}

export function readStationState() { return fetchJson(statusUrl); }

export async function readBroadcastMode() {
  var response = await fetch(broadcastModeUrl, { cache: "no-store", mode: "cors", credentials: "omit", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return (await response.text()).trim();
}

export async function readTrackHistory() {
  var response = await fetch(historyUrl, { cache: "no-store", mode: "cors", credentials: "omit" });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json();
}
