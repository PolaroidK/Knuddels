"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

async function main() {
  const build = path.resolve(__dirname, "../../../../build/live-studio");
  process.env.ELECTRON_BUILDER_CACHE ||= path.join(build, "tool-cache");
  const root = path.join(build, "test-tools/icecast-test");
  const archive = path.join(root, "icecast_win64_2.5.0.exe");
  await fs.mkdir(root, { recursive: true });
  const expected = "ad412cbe5d3d3804ea6208dfb4be8d8a25ecb94d62f46bc5a9aa8fa0f2f647c9";
  const hash = async file => crypto.createHash("sha256").update(await fs.readFile(file)).digest("hex");
  if (await hash(archive).catch(() => "") !== expected) {
    const response = await fetch("https://downloads.xiph.org/releases/icecast/icecast_win64_2.5.0.exe");
    if (!response.ok) throw new Error("Icecast-Testwerkzeug konnte nicht geladen werden.");
    await fs.writeFile(archive, Buffer.from(await response.arrayBuffer()));
  }
  if (await hash(archive) !== expected) throw new Error("Icecast-Prüfsumme stimmt nicht.");
  // Der vollständige 7-Zip-Leser unterstützt den NSIS-Testinstaller; 7za nicht.
  const sevenZip = require.resolve("electron-winstaller/vendor/7z.exe");
  const result = spawnSync(sevenZip, ["x", "-y", "-bd", "-o" + path.join(root, "server"), archive], { windowsHide: true, encoding: "utf8" });
  if (result.status !== 0) throw new Error("Icecast-Testwerkzeug konnte nicht entpackt werden: " + (result.stderr || result.error?.message || ""));
  await fs.access(path.join(root, "server/bin/icecast.exe"));
  console.log("Icecast 2.5.0 nur entpackt; keine Installation und keine Produktbeilage.");
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
