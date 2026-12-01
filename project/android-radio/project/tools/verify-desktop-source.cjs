const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');

// Verifiziert das konkrete bereitgestellte Quellarchiv, ohne Token oder Archivdateien auszugeben.
async function verifyDesktopSource(source, fetchAuthorized, directory) {
  const ref = source.storageSource;
  assert.ok(ref?.bucket && ref.object && ref.generation, 'Die bereitgestellte Quellgeneration fehlt.');
  const target = new URL(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(ref.bucket)}/o/${encodeURIComponent(ref.object)}`);
  target.searchParams.set('alt', 'media'); target.searchParams.set('generation', ref.generation);
  const response = await fetchAuthorized(target);
  assert.equal(response.status, 200, 'Bereitgestelltes Quellarchiv nicht lesbar.');
  const bytes = Buffer.from(await response.arrayBuffer());
  const program = [
    'import sys,zipfile,json,hashlib,pathlib,io',
    'z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); root=pathlib.Path(sys.argv[1])',
    'files=sorted(p for p in root.iterdir() if p.suffix==".js" or p.name in ("package.json","package-lock.json"))',
    'expected=sorted(p.name for p in files)',
    'actual=sorted(n for n in z.namelist() if n.endswith(".js") or n in ("package.json","package-lock.json"))',
    'assert not any(pathlib.PurePosixPath(n).name==".secret.local" or pathlib.PurePosixPath(n).name.startswith(".env") for n in z.namelist()), "Lokale Geheimnis-/Emulatorkonfiguration im Archiv"',
    'assert actual==expected, "Bereitgestellter Quelldateisatz weicht ab"',
    'checked=[]',
    'for p in files:',
    ' a=z.read(p.name).replace(b"\\r\\n",b"\\n"); b=p.read_bytes().replace(b"\\r\\n",b"\\n")',
    ' assert a==b, "Bereitgestellte Quelle weicht ab: "+p.name',
    ' checked.append({"file":p.name,"normalizedSha256":hashlib.sha256(b).hexdigest()})',
    'print(json.dumps(checked))',
  ].join('\n');
  const files = JSON.parse(execFileSync('python', ['-c', program, path.resolve(directory)], { input: bytes, encoding: 'utf8' }));
  return { generation: ref.generation, archiveSha256: createHash('sha256').update(bytes).digest('hex'), files, verified: true };
}
module.exports = { verifyDesktopSource };
