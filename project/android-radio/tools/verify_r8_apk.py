"""R8-Full-Mode und zum APK passende Mapping-/Ressourcennachweise prüfen."""
import argparse
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def validate(apk, reports):
    mapping = (reports / "mapping.txt").read_text(encoding="utf-8")
    match = re.search(r"^# pg_map_id: (\S+)$", mapping, re.M)
    if "# compiler: R8" not in mapping or not match:
        raise ValueError("Der R8-Mapping-Nachweis fehlt.")
    config = (reports / "configuration.txt").read_text(encoding="utf-8")
    if re.search(r"^-(?:dontshrink|dontoptimize|dontobfuscate)\s*$", config, re.M):
        raise ValueError("Die effektiven Regeln schalten die Optimierung pauschal ab.")
    resources = (reports / "resources.txt").read_text(encoding="utf-8")
    if "reachable from" not in resources:
        raise ValueError("Der Ressourcenoptimierungsnachweis fehlt.")
    with zipfile.ZipFile(apk) as archive:
        dex = [name for name in archive.namelist() if re.fullmatch(r"classes\d*\.dex", name)]
        if not dex:
            raise ValueError("Die APK enthält keine DEX-Dateien.")
        for name in dex:
            markers = re.findall(rb"~~R8(\{[^\x00]+\})", archive.read(name))
            valid = False
            for raw in markers:
                try:
                    marker = json.loads(raw)
                except (ValueError, UnicodeError):
                    continue
                if marker.get("compilation-mode") == "release" and marker.get("r8-mode") == "full" and marker.get("pg-map-id") == match[1]:
                    valid = True
            if not valid:
                raise ValueError("Die Release-DEX passt nicht zum R8-Full-Mode-Mapping: " + name)
    return {"mappingId": match[1], "dexFiles": len(dex), "unreachableResources": resources.count("is not reachable.")}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--module", choices=("android", "wear"), required=True)
    parser.add_argument("apk", type=Path)
    args = parser.parse_args()
    result = validate(args.apk, ROOT / f"../../build/android-radio/{args.module}/outputs/mapping/release")
    print(f"R8 {args.module}: Full Mode, passendes Mapping und Ressourcenbericht bestätigt; " + json.dumps(result))


if __name__ == "__main__":
    main()
