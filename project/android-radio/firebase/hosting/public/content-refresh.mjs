// Eine Anfrage je Inhalt; neuere Signale während eines Abrufs lösen danach einen weiteren Abruf aus.
export function revisionLoader({ load, apply, revision = value => value.revision }) {
  const records = new Map();
  return function refresh(id, wanted = 0) {
    let record = records.get(id);
    if (!record) { record = { wanted: 0, applied: -1, flight: null }; records.set(id,record); }
    record.wanted = Math.max(record.wanted,wanted);
    if (record.flight) return record.flight;
    record.flight = (async () => {
      let value;
      do {
        const target = record.wanted;
        value = await load(id);
        const next = revision(value);
        if (!Number.isSafeInteger(next) || next < 0) throw new Error('Die Inhaltsrevision ist ungültig.');
        if (next > record.applied) { await apply(id,value); record.applied=next; }
        if (record.wanted <= target) break;
      } while (true);
      return value;
    })().finally(()=>{record.flight=null;});
    return record.flight;
  };
}
