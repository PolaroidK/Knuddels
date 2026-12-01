"use strict";
const fs = require("node:fs");
const path = require("node:path");
const project = path.resolve(__dirname, "..");
const templates = path.join(project, "ui");
const target = path.join(project, "src/index.html");
const shell = fs.readFileSync(path.join(templates, "shell.html"), "utf8");
const output =
  "<!-- Erzeugt mit npm run ui:build aus project/ui/. Diese Ausgabe nicht von Hand bearbeiten. -->\n" +
  shell.replace(/\{\{view:([a-z0-9/-]+)\}\}/g, (_, name) => {
    if (name.includes("..") || name.startsWith("/"))
      throw new Error("Ungültige Oberflächenvorlage.");
    const source = path.join(templates, name + ".html");
    return fs.readFileSync(source, "utf8");
  });
if (/\{\{view:/.test(output))
  throw new Error("Nicht aufgelöste Oberflächenvorlage.");
if (process.argv.includes("--check")) {
  if (fs.readFileSync(target, "utf8") !== output)
    throw new Error(
      "Oberflächenvorlagen und Ausgabe unterscheiden sich. npm run ui:build ausführen.",
    );
  console.log(
    "Fachliche Oberflächenvorlagen und erzeugte Ausgabe sind identisch.",
  );
} else {
  fs.writeFileSync(target, output, "utf8");
  console.log("Oberfläche aus den zuständigen Vorlagen zusammengesetzt.");
}
