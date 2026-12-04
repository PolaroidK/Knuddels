// Monatsauswertung und CSV-Export für berechtigte Konten.
import { node } from './listener-charts-view.js';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthFormat = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });
const numberFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
export function monthLabel(month) { return monthFormat.format(new Date(`${month}-15T12:00:00Z`)); }

// CSV-Inhalt mit Schutz vor Formelinjektion in Tabellenprogrammen.
function reportCsv(report) {
  const cell = value => { let text = String(value); if (/^[=+@\-\t\r]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"', '""') + '"'; };
  const lines = [['Platz', 'Interpret', 'Titel', 'Durchschnitt', 'Stimmen', '1 Stern', '2 Sterne', '3 Sterne', '4 Sterne', '5 Sterne'],
    ...report.rows.map(row => [row.rank, row.artist, row.title, numberFormat.format(row.average), row.votes, ...row.counts])];
  return '﻿' + lines.map(line => line.map(cell).join(';')).join('\r\n');
}

export function createChartsReport({ elements, request, mayView, currentMonth }) {
  const { reportPage, months, reportBody, reportStatus, exportButton } = elements;
  let reportBusy = false, reportVersion = 0, lastReport, reportFor = '', monthsLoaded = false, monthsLoading = false, monthsVersion = 0, reportAccess = false;
  function seedReportMonth() {
    if (months.options.length) return;
    const month = currentMonth() || new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date()).slice(0, 7);
    const option = node('option', '', monthLabel(month)); option.value = month; months.append(option);
  }
  async function loadReportMonths() {
    if (!mayView() || monthsLoaded || monthsLoading) return;
    monthsLoading = true; const version = ++monthsVersion;
    try {
      const data = await request('months');
      if (version !== monthsVersion || !mayView()) return;
      if (!Array.isArray(data.months) || !data.months.length || data.months.some(value => !MONTH.test(value))) throw new Error('Die Monatsauswahl konnte nicht geladen werden.');
      const before = months.value, selected = data.months.includes(before) ? before : data.months[0];
      if ([...months.options].map(option => option.value).join() !== data.months.join()) months.replaceChildren(...data.months.map(value => { const option = node('option', '', monthLabel(value)); option.value = value; return option; }));
      months.value = selected; monthsLoaded = true; months.removeAttribute('title');
      if (selected !== before) load(true);
    } catch (error) { if (version === monthsVersion && mayView()) months.title = error.message; }
    finally { if (version === monthsVersion) monthsLoading = false; }
  }
  async function load(preload = false) {
    if ((!preload && reportPage.hidden) || !mayView()) return;
    seedReportMonth(); loadReportMonths();
    const selected = months.value;
    if (reportBusy && reportFor === selected) return;
    reportBusy = true;
    reportFor = selected;
    if (lastReport?.month !== selected) { exportButton.disabled = true; reportStatus.textContent = 'Auswertung wird geladen …'; reportBody.replaceChildren(); }
    const version = ++reportVersion;
    try {
      const result = await request(`report?month=${encodeURIComponent(selected)}`);
      if (version !== reportVersion || !mayView() || selected !== months.value) return;
      if (result.month !== selected || !Array.isArray(result.rows) || !Number.isSafeInteger(result.totalVotes) || result.totalVotes < 0) throw new Error('Die Auswertung konnte nicht geladen werden.');
      lastReport = result;
      reportStatus.textContent = `${result.closed ? 'Abgeschlossener Monat' : 'Laufender Monat'} · ${result.totalVotes} ${result.totalVotes === 1 ? 'Stimme' : 'Stimmen'} · ${result.rows.length} ${result.rows.length === 1 ? 'Song' : 'Songs'}`;
      exportButton.disabled = !result.rows.length;
      reportBody.replaceChildren();
      for (const row of result.rows) {
        const tr = node('tr');
        [row.rank, row.artist, row.title, numberFormat.format(row.average), row.votes].forEach((value, index) => {
          const td = node('td', '', value);
          td.dataset.label = ['Platz', 'Interpret', 'Titel', 'Ø Sterne', row.votes === 1 ? 'Stimme' : 'Stimmen'][index];
          tr.append(td);
        });
        reportBody.append(tr);
      }
      if (!result.rows.length) { const tr = node('tr'), td = node('td', '', 'Für diesen Monat liegen noch keine Bewertungen vor.'); td.colSpan = 5; tr.append(td); reportBody.append(tr); }
    } catch (error) { if (version === reportVersion && mayView()) { reportStatus.textContent = error.message; exportButton.disabled = true; } }
    finally { if (version === reportVersion) reportBusy = false; }
  }
  // Rechtewechsel: ohne Berechtigung alle Auswertungsstände verwerfen, bei neuer Berechtigung vorladen.
  function updateAccess() {
    if (!mayView()) { reportAccess = false; reportVersion++; monthsVersion++; monthsLoaded = false; monthsLoading = false; reportBusy = false; reportFor = ''; lastReport = null; reportBody.replaceChildren(); months.replaceChildren(); seedReportMonth(); reportStatus.textContent = ''; exportButton.disabled = true; }
    else if (!reportAccess) { reportAccess = true; load(true); }
    else if (!reportPage.hidden) load();
  }
  function bind() {
    months.addEventListener('change', () => { reportVersion++; reportBusy = false; load(); });
    exportButton.addEventListener('click', () => {
      if (!mayView() || !lastReport?.rows.length) return;
      const url = URL.createObjectURL(new Blob([reportCsv(lastReport)], { type: 'text/csv;charset=utf-8' }));
      const link = node('a'); link.href = url; link.download = `MischWerk-Hoerercharts_${lastReport.month}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }
  return { seedReportMonth, load, updateAccess, bind };
}
