// Laden und Bestätigen des öffentlichen Teamstands; ältere Revisionen überschreiben nie einen neueren Stand.
import { getRadioFirebaseClient } from "./firebase-client.js";
import { isLocalTeamPreview, readPreviewTeam } from "./team-preview-data.js";

async function readPublicTeam() {
  const client = await getRadioFirebaseClient();
  if (!client) throw new Error("local_preview");
  return (await client.callable("getPublicTeam")({})).data;
}

// render erhält jeden neu bestätigten Stand; refresh() liefert den bestätigten Stand oder null.
export function createTeamStore({ render }) {
  let confirmedTeam = null, teamFlight = null, teamAgain = false;
  function refresh() {
    if (teamFlight) { teamAgain = true; return teamFlight; }
    teamFlight = fetchTeam().finally(() => { teamFlight = null; if (teamAgain) { teamAgain = false; refresh(); } });
    return teamFlight;
  }
  async function fetchTeam() {
    const status = document.getElementById("team-status");
    const members = document.getElementById("team-members");
    const retry = document.getElementById("team-retry");
    if (!confirmedTeam && members) members.setAttribute("aria-busy", "true");
    try {
      const data = isLocalTeamPreview ? readPreviewTeam() : await readPublicTeam();
      if (!data || data.ready !== true || !Array.isArray(data.profiles ?? data.moderators)) throw new Error("team_unavailable");
      if (confirmedTeam && !isLocalTeamPreview && ((data.contentRevision ?? 0) < (confirmedTeam.contentRevision ?? 0) || (data.profileRevision ?? 0) < (confirmedTeam.profileRevision ?? 0) || data.revision < confirmedTeam.revision)) return confirmedTeam;
      if (members) members.setAttribute("aria-busy", "false");
      if (retry) retry.hidden = true;
      if (status) status.textContent = data.ready && (data.profiles ?? data.moderators).length ? "" : "Das Team stellt sich bald vor.";
      if (confirmedTeam && !isLocalTeamPreview && ['contentRevision', 'profileRevision', 'revision'].every(key => (data[key] ?? 0) === (confirmedTeam[key] ?? 0))) {
        window.dispatchEvent(new CustomEvent('radio:team-data', { detail: { data: confirmedTeam } })); return confirmedTeam;
      }
      render(data);
      confirmedTeam = data;
      window.dispatchEvent(new CustomEvent("radio:team-data", { detail: { data } }));
      return data;
    } catch (error) {
      if (members) members.setAttribute("aria-busy", "false");
      if (status) status.textContent = "Das Team ist gerade nicht erreichbar.";
      if (retry) retry.hidden = false;
      window.dispatchEvent(new CustomEvent("radio:team-data", { detail: { error } }));
      return null;
    }
  }
  // Anstoß von außen (Seitentexte, Wiederholen, Seitenwechsel, Intervall) ohne globale Funktionsadapter.
  function bind() {
    window.addEventListener("radio:team-refresh", refresh);
    document.getElementById("team-retry").addEventListener("click", refresh);
    window.addEventListener("radio:pagechange", () => { if (location.hash === "#team") refresh(); });
    setInterval(() => {
      if (document.hidden) return;
      if (document.body.dataset.page === "team") refresh();
    }, 15000);
  }
  return { refresh, bind };
}
