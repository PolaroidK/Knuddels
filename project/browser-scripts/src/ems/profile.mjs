// Profilangaben eines Beteiligten lesen und einordnen.
import { caseAnalysis } from './analysis.mjs';

// Nur das bekannte Geschlechtsfeld korrigieren, keine zweite Dekodierung
// von HTML, Nicks, E-Mail-Kennungen oder anderen Profiltexten vornehmen.
export function parseEmsProfile(participant) {
    const info = participant.info || '';
    const genderToken = info.match(/(?:^|[,;]\s*)(männlich|mÃ¤nnlich|mÃƒÂ¤nnlich|m�nnlich|männl\.|weiblich|weibl\.|divers)(?=\s*(?:[,;]|$))/i)?.[1];
    const gender = genderToken ? (/^m/i.test(genderToken) ? 'männlich' : /^w/i.test(genderToken) ? 'weiblich' : 'divers') : 'Nicht angegeben';
    const age = info.match(/(?:^|\D)(\d{1,3})\s*Jahre\b/i)?.[1] || '';
    const minutes = info.match(/(?:^|[,;]\s*)([\d.\s]+)\s*Minuten\b/i)?.[1]?.trim() || '';
    const registration = info.match(/(?:Registriert|Reg\.)\s*:\s*([^)]*)/i)?.[1]?.trim() || '';
    const status = info.match(/(?:Accountstatus|Status)\s*:\s*([^,;]+)/i)?.[1]?.trim()
        || info.match(/\),\s*([^,;]+)/)?.[1]?.trim()
        || info.match(/(?:^|[,;]\s*)(Admin|Ehrenmitglied|Stammi|Stammchatter|Familymitglied|Family|Mitglied|Newbie)(?=\s*(?:[,;]|$))/i)?.[1]?.trim()
        || '';
    return { nick: participant.nick, gender, age, minutes, registration, status };
}

export function statusColor(status) {
    return { familymitglied: '#0080FF', family: '#0080FF', stammi: '#01DF01', stammchatter: '#01DF01',
        ehrenmitglied: '#01DF01', admin: '#FE2E2E' }[caseAnalysis.normalize(status)] || 'inherit';
}
