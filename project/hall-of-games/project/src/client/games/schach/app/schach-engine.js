// Kapselt die asynchrone Web-Worker-Kommunikation der fünf Stärkestufen.
(function () { var url = window.HogAssetUrl ? HogAssetUrl('app/engine-worker.js') : 'app/engine-worker.js', worker = typeof Worker === 'function' ? new Worker(url) : null, pending = null;
  if (worker) { worker.onmessage = function (event) { var data = event.data || {}; if (pending && data.id === pending.id) { var callback = pending.callback; pending = null; callback(data.move || null); } }; }
  window.HogChessEngine = { choose: function (state, callback) { var id, seed; if (!worker || pending || !state || !state.fen) { return false; } seed = window.HogClientRandom ? HogClientRandom.index(2147483647) : 1; id = String(Date.now()) + '-' + seed; pending = { id: id, callback: callback }; worker.postMessage({ id: id, fen: state.fen, level: state.strength || 'Mittel', seed: seed }); return true; } };
}());
