"use strict";
// Lokaler Debug-Client für isolierte Tests des wirklichen Electron-Pakets.
const net = require("node:net");
const { once } = require("node:events");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function freePort() {
  const s = net.createServer(); s.listen(0, "127.0.0.1"); await once(s, "listening");
  const p = s.address().port; await new Promise(resolve => s.close(resolve)); return p;
}
async function until(fn, label, timeout = 30000) {
  const end = Date.now() + timeout;
  while (true) {
    const value = await fn(); if (value) return value;
    if (Date.now() > end) throw new Error(label);
    await sleep(100);
  }
}
class Cdp {
  constructor(socket) {
    this.socket = socket; this.id = 0; this.pending = new Map(); this.paused = []; this.scripts = new Map(); this.navigations=0;
    socket.addEventListener("message", e => {
      const m = JSON.parse(e.data); const task = this.pending.get(m.id);
      if (m.method === 'Debugger.scriptParsed') this.scripts.set(m.params.scriptId,m.params.url);
      if (m.method === 'Debugger.paused') this.paused.push(m.params);
      if (m.method === 'Page.frameNavigated' && !m.params.frame.parentId) this.navigations++;
      if (task) { this.pending.delete(m.id); clearTimeout(task.timer); m.error ? task.reject(new Error(m.error.message)) : task.resolve(m.result); }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url); await new Promise((resolve, reject) => { ws.addEventListener("open", resolve, {once:true}); ws.addEventListener("error", reject, {once:true}); });
    return new Cdp(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP-Zeitüberschreitung: ${method}`)); }, 45000);
      this.pending.set(id, {resolve,reject,timer}); this.socket.send(JSON.stringify({id,method,params}));
    });
  }
  async evaluate(expression) {
    const r = await this.send("Runtime.evaluate", {expression, awaitPromise:true, returnByValue:true}).catch(error=>{throw new Error(error.message+': '+expression.slice(0,90));});
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  }
  close() { this.socket.close(); }
  async reload() {
    await this.send('Page.enable'); const before=this.navigations;
    await this.send('Page.reload');
    await until(()=>this.navigations>before,'Neuladen ohne Navigation');
    await until(()=>this.evaluate("document.readyState === 'complete' && Boolean(window.mischwerk)"),'Oberfläche nach Neuladen nicht bereit');
    await until(()=>this.evaluate("document.querySelector('#auth-gate').hidden && !document.querySelector('#app-shell').inert && studio.queue.isReady()"),
      'Profil und Warteschlange nach Neuladen nicht bereit');
  }
}
async function endpoint(port, predicate) {
  return until(async () => { try { return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(predicate); } catch { return false; } }, "Debug-Schnittstelle nicht bereit");
}

module.exports={Cdp,endpoint,freePort,until,sleep};
