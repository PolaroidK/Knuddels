// Teamseite: verbindet Teamstand, öffentliche Ansicht und Profilbearbeitung über ausdrückliche Übergaben.
import { normalizeProfile } from "./team-preview-data.js";
import { createTeamStore } from './team-store.js';
import { createTeamView } from './team-view.js';
import { createTeamEditor } from './team-editor.js';

export function initTeamPage() {
  // Der dargestellte Teamstand gehört ausschließlich dieser Seite.
  let team = { moderators: [], revision: 0 };
  let teamLoaded = false;

  function render(data) {
    const focusedId = document.activeElement?.closest(".team-card")?.dataset.memberId;
    team = { ...data, moderators: (data.profiles ?? data.moderators).map(normalizeProfile) };
    teamLoaded = true;
    editor.teamChanged();
    view.renderMembers(editor.shownProfiles(), focusedId, team.moderators.length);
    view.syncDialog(team.moderators);
    editor.refreshEditorOptions();
  }

  const store = createTeamStore({ render });
  const view = createTeamView({ cardMode: id => editor.cardMode(id), onActivate: (id, card) => editor.activate(id, card) });
  const editor = createTeamEditor({ team: () => team, isLoaded: () => teamLoaded, view, render, refresh: store.refresh });
  view.bind();
  editor.bind();
  store.bind();
  store.refresh();
  return { refresh: store.refresh };
}
