"use strict";

const { randomUUID } = require("node:crypto");
const { Writable } = require("node:stream");

// Beobachtet lokale Nutzdaten, keine unabhängige Bestätigung des Hörers.
class BroadcastProgress {
  constructor({ now = () => performance.now(), randomId = randomUUID } = {}) {
    this.now = now;
    this.randomId = randomId;
    this.sequence = 0;
    this.invalidate();
  }

  begin() {
    this.invalidate();
    this.connectionGeneration = this.randomId();
    return this.connectionGeneration;
  }

  invalidate() {
    this.connectionGeneration = null;
    this.pcmBytes = 0;
    this.sourceBytes = 0;
    this.pcmAt = null;
    this.sourceAt = null;
    this.previous = { pcmFrames: 0, sourceAudioBytes: 0 };
  }

  pcm(bytes) {
    if (!this.connectionGeneration || bytes <= 0) return;
    const before = Math.floor(this.pcmBytes / 8);
    this.pcmBytes += bytes;
    if (Math.floor(this.pcmBytes / 8) > before) this.pcmAt = this.now();
  }

  source(bytes, generation) {
    if (!generation || generation !== this.connectionGeneration || bytes <= 0) return;
    this.sourceBytes += bytes;
    this.sourceAt = this.now();
  }

  sample() {
    if (!this.connectionGeneration || this.pcmAt === null || this.sourceAt === null) return null;
    const pcmFrames = Math.floor(this.pcmBytes / 8);
    const sourceAudioBytes = this.sourceBytes;
    const progressAgeMs = Math.ceil(Math.max(0, this.now() - Math.min(this.pcmAt, this.sourceAt)));
    if (progressAgeMs > 5000 || pcmFrames <= this.previous.pcmFrames
        || sourceAudioBytes <= this.previous.sourceAudioBytes) return null;
    this.previous = { pcmFrames, sourceAudioBytes };
    return {
      connectionGeneration: this.connectionGeneration,
      evidence: { confirmationSeq: ++this.sequence, pcmFrames, sourceAudioBytes, progressAgeMs },
    };
  }
}

function createSourceWriter(socket, onWritten) {
  return new Writable({
    // Erst die lokale Socket-Rückmeldung gibt den nächsten begrenzten Block frei.
    write(chunk, encoding, done) {
      socket.write(chunk, error => {
        if (!error) onWritten(chunk.length);
        done(error);
      });
    },
  });
}

module.exports = { BroadcastProgress, createSourceWriter };
