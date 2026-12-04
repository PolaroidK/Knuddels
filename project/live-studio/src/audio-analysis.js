"use strict";

const { spawn } = require("node:child_process");
const ANALYSIS_VERSION = 2;
const TARGET_LUFS = -18;
const DEFAULT_NORMALIZATION_GAIN = 1;

// Altdaten-Lesekompatibilität: allowLegacy akzeptiert zwischengespeicherte Analysen der Version 1
// (library-*-metadata.json); neue Analysen verwenden ausschließlich ANALYSIS_VERSION.
function analysisIsValid(value, allowLegacy = false) {
  return (value?.version === ANALYSIS_VERSION || allowLegacy && value?.version === 1) && Number.isFinite(value.duration) && value.duration > 0
    && Number.isFinite(value.cueIn) && Number.isFinite(value.cueOut) && value.cueIn >= 0 && value.cueOut > value.cueIn
    && value.cueOut <= value.duration + .1 && Number.isFinite(value.normalizationGain) && value.normalizationGain >= .02 && value.normalizationGain <= 4;
}

function detectEdgeFade(points, reference, cueIn, cueOut, incoming) {
  const edge = points.filter(point => point.time >= cueIn + (incoming ? .35 : 0) && point.time <= cueOut
    && point.time >= (incoming ? cueIn : cueOut - 12) && point.time <= (incoming ? cueIn + 12 : cueOut)
    && point.lufs > -65);
  if (edge.length < 3) return 0;
  const strong = incoming ? edge.find(point => point.lufs >= reference - 4)
    : edge.findLast(point => point.lufs >= reference - 4);
  if (!strong) return 0;
  const window = edge.filter(point => incoming ? point.time <= strong.time : point.time >= strong.time);
  if (window.length < 3) return 0;
  const weak = incoming ? window[0] : window.at(-1);
  if (reference - weak.lufs < 6) return 0;
  let consistent = 0;
  for (let i = 1; i < window.length; i++) {
    const change = window[i].lufs - window[i - 1].lufs;
    if (incoming ? change >= -1 : change <= 1) consistent++;
  }
  if (consistent / (window.length - 1) < .65) return 0;
  return Math.max(0, Math.min(12, incoming ? strong.time - cueIn - .4 : cueOut - strong.time));
}

function replayGain(common = {}) {
  const gain = common.replaygain_track_gain;
  const db = typeof gain === "number" ? gain : gain?.dB;
  const peak = typeof common.replaygain_track_peak === "number" ? common.replaygain_track_peak : common.replaygain_track_peak?.ratio;
  if (!Number.isFinite(db)) return null;
  let result = Math.pow(10, Math.max(-24, Math.min(12, db)) / 20);
  if (Number.isFinite(peak) && peak > 0) result = Math.min(result, Math.pow(10, -1.5 / 20) / peak);
  return Math.max(.02, Math.min(4, result));
}

function analyzeAudioFile(ffmpegPath, filePath, duration, signal) {
  if (signal?.aborted) return Promise.resolve(null);
  const knownDuration = Number.isFinite(duration) && duration > 0 ? duration : null;
  duration = knownDuration ?? Infinity;
  return new Promise((resolve) => {
    const process = spawn(ffmpegPath, ["-nostdin", "-hide_banner", "-nostats", "-loglevel", "info",
      "-threads", "1", "-filter_threads", "1", "-protocol_whitelist", "file,pipe", "-i", filePath,
      "-map", "0:a:0", "-vn", "-sn", "-dn", "-af", "ebur128=peak=true:framelog=info,silencedetect=noise=-55dB:d=0.08",
      "-f", "null", "-", "-progress", "pipe:1"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let pending = "", progress = "", integrated = null, truePeak = null, silenceStart = null, lastSilence = null, cueIn = 0, cueOut = duration, decodedDuration = 0;
    const head = [], tail = [];
    const timeout = setTimeout(() => process.kill(), knownDuration ? Math.min(90000, Math.max(15000, duration * 100)) : 90000);
    const abort = () => process.kill();
    signal?.addEventListener("abort", abort, { once: true });
    process.stdout.setEncoding("utf8"); process.stderr.setEncoding("utf8");
    process.stdout.on("data", chunk => {
      progress += chunk;
      const lines = progress.split(/\r?\n/); progress = lines.pop();
      for (const line of lines) if (line.startsWith("out_time_us=")) decodedDuration = Number(line.slice(12)) / 1e6 || decodedDuration;
    });
    const readLine = line => {
      const frame = line.match(/\bt:\s*([\d.]+).*?\bM:\s*([-\d.]+).*?\bS:\s*([-\d.]+)/);
      if (frame) {
        const point = { time: Number(frame[1]), lufs: Number(frame[2]) };
        if (Number.isFinite(point.lufs)) { if (point.time <= 30) head.push(point); tail.push(point); if (tail.length > 300) tail.shift(); }
      }
      const loudness = line.match(/\bI:\s*([-\d.]+)\s+LUFS/);
      if (loudness) integrated = Number(loudness[1]);
      const peak = line.match(/\bPeak:\s*([-\d.]+)\s+dBFS/);
      if (peak) truePeak = Number(peak[1]);
      const start = line.match(/silence_start:\s*([-\d.]+)/);
      if (start) silenceStart = Number(start[1]);
      const end = line.match(/silence_end:\s*([-\d.]+)/);
      if (end && silenceStart !== null) {
        const time = Number(end[1]);
        if (silenceStart < .1) cueIn = Math.max(0, time - .02);
        lastSilence = { start: silenceStart, end: time };
        silenceStart = null;
      }
    };
    process.stderr.on("data", chunk => { pending += chunk; const lines = pending.split(/\r?\n/); pending = lines.pop(); lines.forEach(readLine); });
    let settled = false;
    const finish = value => { if (settled) return; settled = true; clearTimeout(timeout); signal?.removeEventListener("abort", abort); resolve(value); };
    process.on("error", () => finish(null));
    process.on("close", code => {
      if (pending) readLine(pending);
      if (code !== 0 || signal?.aborted) return finish(null);
      const actualDuration = decodedDuration > 0 ? decodedDuration : duration;
      if (!Number.isFinite(actualDuration) || actualDuration <= 0) return finish(null);
      duration = Math.min(duration, actualDuration);
      if (silenceStart !== null) cueOut = Math.min(duration, silenceStart + .02);
      else if (lastSilence?.end >= actualDuration - .03) cueOut = Math.min(duration, lastSilence.start + .02);
      cueOut = Math.min(cueOut, duration);
      const silent = !Number.isFinite(integrated) || integrated <= -65 || cueOut - cueIn < .1;
      if (silent) { cueIn = 0; cueOut = duration; }
      const levels = [...head, ...tail].map(point => point.lufs).filter(level => level > -60).sort((a, b) => a - b);
      const reference = levels[Math.floor(levels.length * .75)] ?? -18;
      const firstStrong = head.find(point => point.time >= cueIn && point.lufs >= reference - 4);
      const lastStrong = tail.findLast(point => point.time <= cueOut && point.lufs >= reference - 4);
      const introSeconds = !silent && firstStrong ? Math.max(0, Math.min(12, firstStrong.time - cueIn - .4)) : 0;
      const outroSeconds = !silent && lastStrong ? Math.max(0, Math.min(12, cueOut - lastStrong.time)) : 0;
      const introFadeSeconds = silent ? 0 : detectEdgeFade(head, reference, cueIn, cueOut, true);
      const outroFadeSeconds = silent ? 0 : detectEdgeFade(tail, reference, cueIn, cueOut, false);
      let gainDb = silent ? 0 : Math.max(-24, Math.min(12, TARGET_LUFS - integrated));
      if (Number.isFinite(truePeak)) gainDb = Math.min(gainDb, -1.5 - truePeak);
      finish({ version: ANALYSIS_VERSION, duration, cueIn, cueOut, introSeconds, outroSeconds, silent,
        introFadeSeconds, outroFadeSeconds,
        integratedLufs: silent ? null : integrated, truePeakDb: truePeak,
        normalizationGain: Math.max(.02, Math.min(4, Math.pow(10, gainDb / 20))) });
    });
  });
}

module.exports = { DEFAULT_NORMALIZATION_GAIN, analysisIsValid, replayGain, analyzeAudioFile };
