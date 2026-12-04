from pathlib import Path
import argparse,re,zipfile

# Bereichswurzel project/michasecke; temporäre Ausgaben nur unter build/michasecke/ im Repository-Stamm.
area=Path(__file__).resolve().parents[1]
build=area.parents[1]/'build'/'michasecke'
parser=argparse.ArgumentParser(description='Geprüftes lokales FTP-Transportarchiv unter build/michasecke/.')
parser.add_argument('--output-dir',type=Path,default=build/'release-check')
args=parser.parse_args()
dist=build/'dist'
expected=['app.config','config.js','main.js','server','www']
if sorted(p.name for p in dist.iterdir())!=expected:
    raise RuntimeError('Unerwarteter Inhalt im geprüften FTP-Root.')
version=re.search(r'^appVersion=(\S+)\s*$',(dist/'app.config').read_text(encoding='utf-8'),re.M)[1]
if not re.fullmatch(r'\d+\.\d+',version):
    raise RuntimeError('Unerwartete öffentliche App-Version.')
if build.exists() and build.is_symlink():
    raise RuntimeError('build/michasecke darf keine Verknüpfung sein.')
build.mkdir(parents=True,exist_ok=True)
output=args.output_dir.resolve()
if not output.is_relative_to(build.resolve()):
    raise RuntimeError('Archivziel muss unter build/michasecke/ liegen.')
destination=output/f'Michasecke_{version}_FTP.zip'
if destination.exists():
    raise RuntimeError('Vorhandenes geprüftes Archiv nicht überschreiben; eigenes Ausgabeverzeichnis wählen.')
destination.parent.mkdir(parents=True,exist_ok=True)
files=sorted(p for p in dist.rglob('*') if p.is_file())
with zipfile.ZipFile(destination,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
    for source in files:
        if not source.resolve().is_relative_to(dist.resolve()):
            raise RuntimeError('Dateipfad verlässt das geprüfte FTP-Root.')
        entry=zipfile.ZipInfo(source.relative_to(dist).as_posix(),date_time=(1980,1,1,0,0,0))
        entry.compress_type=zipfile.ZIP_DEFLATED
        entry.external_attr=0o100644<<16
        archive.writestr(entry,source.read_bytes())
print(f'{destination} ({len(files)} Dateien)')
