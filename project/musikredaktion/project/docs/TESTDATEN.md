# Synthetische Audio-Testeingaben

Die Dateien liegen unter `project/MischWerk.Musikredaktion.Tests/Fixtures/`.

`testton.mp3` enthält ausschließlich einen erzeugten Sinuston: 440 Hz,
6 Sekunden, 44.100 Hz, Stereo, 128 kbit/s. Es handelt sich weder um Musik
noch um eine Aufnahme einer Person. Die Datei gehört zu den Testeingaben;
sie wird ins Prüfprogramm kopiert, aber nicht in die Anwendung ausgeliefert.

Erzeugung mit FFmpeg 7.1 und libmp3lame, ohne Metadaten:

```powershell
ffmpeg -f lavfi -i "sine=frequency=440:sample_rate=44100:duration=6" -af "volume=0.25" -ac 2 -c:a libmp3lame -b:a 128k -map_metadata -1 -write_id3v1 0 -id3v2_version 0 -bitexact project/MischWerk.Musikredaktion.Tests/Fixtures/testton.mp3
```

FFmpeg ist nur zur Neuerzeugung dieser Fixture nötig. Build und Prüfungen
verwenden die versionierte Datei; die Schnittprüfungen verwenden zusätzlich das mitgelieferte FFmpeg. Bei einer
bewussten Neuerzeugung sind Gain-, Tag- und Nutzdatenprüfungen erneut auszuführen.
Die genaue Bytefolge kann von der Encoder-Version abhängen.

## Künstliche Sprachprobe

`schnitt-sprache.wav` wurde am 9. November 2026 mit Windows SAPI und
„Microsoft Hedda Desktop – German“ erzeugt. Es handelt sich um synthetische
Sprachausgabe, keine Aufnahme einer Person. Der Text lautet:

> Willkommen bei Radio Mischwerk. Dies ist eine künstlich erzeugte Ansage. Gleich beginnt unsere Musik. Wir wünschen viel Freude beim Zuhören.

SHA-256: `b2c19108f599f80eb24f9f51e673dba0a88b8184080d962a383ce3de2a6d534a`.
Die Fixture prüft die tatsächliche lokale Whisper-Transkription und wird
ausschließlich in die Testausgabe kopiert. Der reguläre Prüfweg benötigt
keine installierte Windows-Sprachstimme; zur Neuerzeugung dient SAPI
`SpVoice` mit `SpFileStream`, geöffnet im Schreibmodus 3.

## Gemeinsame Ramp-Dateiuhr

`ramp-clock-2000ms.mp3` ist eine ausschließlich synthetische Referenz mit zwei
Sekunden Stille vor zwei Sekunden 1000-Hz-Sinuston, 44.100 Hz, Stereo,
192 kbit/s. Sie wurde mit FFmpeg/LAME und den unten genannten
Erzeugungsargumenten erzeugt und dient der gemeinsamen Decoderprüfung. Sie enthält keinen Gesang und
belegt keine Erkennungsqualität. Die Datei wird nur in Tests kopiert.

Datei-SHA-256: `62390ff41dbab5f54e503f564594400aee1d8691b485d77e791d70604c41c8f1`.
AudioBounds-SHA-256: `612e5231e1f4a946bfcd48a715619c5aa94b04f9ea71d7d85a088e3b590fd45e`.

Erzeugungsargumente: `-f lavfi -i sine=frequency=1000:sample_rate=44100:duration=2
-af adelay=2000:all=1 -ac 2 -codec:a libmp3lame -b:a 192k`. Konkrete Encoder-
Versionen können andere Bytes liefern; deshalb ist die bestätigte Referenz
versioniert. Der Test vergleicht NAudio-Dateiuhr und den kanonischen Mono-/16-kHz-
Adapter direkt am selben Signal. Ein pauschaler Offset gegenüber FFmpeg wird
nicht verwendet.
