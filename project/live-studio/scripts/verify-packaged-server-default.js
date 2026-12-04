"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const asar = require("@electron/asar");
const { validateBundledServerDefault } = require("../src/server-default-profile");

async function validateFile(filename) {
  try {
    validateBundledServerDefault(JSON.parse(await fs.readFile(filename, "utf8")));
  } catch {
    throw new Error("Die öffentliche Sendervorgabe fehlt, ist ungültig oder enthält unerlaubte Felder. Zugangsdaten dürfen nicht mitgeliefert werden.");
  }
}

module.exports = async function verifyPackagedServerDefault(context) {
  await validateFile(path.join(context.appOutDir, "resources", "server-default.json"));
  const sourceIcon = await fs.readFile(path.join(__dirname, '..', 'assets', 'radio.ico'));
  if (!sourceIcon.equals(await fs.readFile(path.join(context.appOutDir, 'resources', 'radio.ico'))))
    throw new Error('Das Programmpaket enthält nicht das aktuelle Radio-Symbol.');
  const archive = path.join(context.appOutDir, "resources", "app.asar");
  const sourceRoot = path.join(__dirname, "..", "src");
  async function verifySources(directory, relative = "src") {
    for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
      const sourcePath = path.join(directory, entry.name);
      const archivePath = path.join(relative, entry.name);
      if (entry.isDirectory()) await verifySources(sourcePath, archivePath);
      else if (entry.isFile()) {
        const source = await fs.readFile(sourcePath);
        if (!source.equals(asar.extractFile(archive, archivePath)))
          throw new Error("Das Anwendungspaket enthält nicht den aktuellen Quellstand.");
      }
    }
  }
  await verifySources(sourceRoot);
  console.log("Öffentliche SPCast-Sendervorgabe im Paket geprüft: keine Zugangsdaten enthalten.");
  console.log("Alle Anwendungsdateien im Paket stimmen mit dem aktuellen Quellstand überein.");
};

if (require.main === module) {
  validateFile(path.join(__dirname, "..", "assets", "server-default.json"))
    .catch((error) => { console.error(error.message); process.exitCode = 1; });
}
