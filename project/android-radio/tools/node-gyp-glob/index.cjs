"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");

// node-gyp 12.4.0 und 13.1.0 benötigen genau diese zwei festen Muster in lib/build.js.
// Kein allgemeiner Globparser: fremde Muster werden vor dem Dateizugriff abgewiesen.
async function glob(pattern, options) {
  if ((pattern !== "build/*.sln" && pattern !== "build/*.mk")
      || !options || options.expandDirectories !== false
      || Object.keys(options).some(key => key !== "expandDirectories")) {
    throw new TypeError("Der node-gyp-Dateileser unterstützt nur seine festgelegten Builddateimuster und Optionen.");
  }
  let entries;
  try { entries = await fs.readdir("build", { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const suffix = pattern === "build/*.sln" ? ".sln" : ".mk";
  const matches = await Promise.all(entries.filter(entry => !entry.name.startsWith(".") && entry.name.endsWith(suffix))
    .map(async entry => {
      const filename = path.join("build", entry.name);
      if (entry.isFile()) return filename.replaceAll(path.sep, "/");
      if (!entry.isSymbolicLink()) return null;
      try { return (await fs.stat(filename)).isFile() ? filename.replaceAll(path.sep, "/") : null; }
      catch (error) { if (error.code === "ENOENT") return null; throw error; }
    }));
  return matches.filter(Boolean);
}

module.exports = { glob };
