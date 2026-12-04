"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Lädt dieselbe Komposition wie die App; Betriebssystemgrenzen bleiben im Test ersetzt.
function createMainRuntimeFixture(filename, supplied) {
  const cache = new Map();
  function load(file) {
    if (cache.has(file)) return cache.get(file);
    const module = { exports: {} };
    const context = vm.createContext({
      ...supplied,
      module,
      exports: module.exports,
      __dirname: path.dirname(file),
      __filename: file,
      require(name) {
        if (/^\.\/main-[a-z-]+\.js$/.test(name))
          return load(path.resolve(path.dirname(file), name)).module.exports;
        return supplied.require(name);
      },
    });
    cache.set(file, context);
    vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
    return context;
  }
  const context = load(filename);
  const runtime = context.module.exports;
  for (const component of Object.values(runtime))
    for (const name of Object.keys(component)) {
      if (["prepare", "connect"].includes(name)) continue;
      Object.defineProperty(context, name, {
        configurable: true,
        get: () => component[name],
        set: (value) => {
          component[name] = value;
        },
      });
    }
  return context;
}
module.exports = { createMainRuntimeFixture };
