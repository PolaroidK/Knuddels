// Aktuelle Suchkriterien der Seite lesen.
import { caseAnalysis } from './analysis.mjs';

export function readQuery() {
    const role = document.querySelector('#involvementtype, select[name="involvementtype"]');
    return { nick: document.querySelector('#involvednick')?.value ?? caseAnalysis.searchValue(location.href, 'involvednick'),
        email: document.querySelector('#involvedemail')?.value ?? caseAnalysis.searchValue(location.href, 'involvedemail'),
        nickRole: role?.value ?? caseAnalysis.searchValue(location.href, 'involvementtype'),
        // Die sichtbare Rollenbeschriftung ist maßgeblich; numerische
        // Rollenwerte werden nicht aus alten Suchlinks erraten.
        reportedNickOnly: /^(?:Gemeldete\(r\)|Gemeldeter|Gemeldete|Gemeldet|Beschuldigte\(r\)|Beschuldigter|Beschuldigte)$/i.test(role?.selectedOptions[0]?.textContent.trim() || '') };
}
