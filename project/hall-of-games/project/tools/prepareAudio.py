"""Erzeugt WAV-Dateien aus den ausgewählten OGG-Originalen.

Benötigt soundfile==0.13.1. Nur der Niederlagenton erhält die gewünschte Verlängerung.
"""
from pathlib import Path
import numpy
import soundfile


def defeat_sequence(original, rate):
    """Fünf Originalimpulse mit 125 ms Pause und abnehmender Lautstärke."""
    pause = numpy.zeros((round(rate * 0.125), original.shape[1]), dtype=numpy.int16)
    sequence = [original]
    for gain in (0.85, 0.7, 0.55, 0.4):
        pulse = original.astype(numpy.float64) * gain
        if gain == 0.4:
            fade = min(len(pulse), round(rate * 0.08))
            pulse[-fade:] *= numpy.linspace(1, 0, fade)[:, None]
        sequence.extend((pause, numpy.rint(pulse).astype(numpy.int16)))
    return numpy.concatenate(sequence)


def write_checked(output, samples, rate):
    soundfile.write(output, samples, rate, format="WAV", subtype="PCM_16")
    check, check_rate = soundfile.read(output, dtype="int16", always_2d=True)
    if rate != check_rate or samples.shape != check.shape or not (samples == check).all():
        raise ValueError("Abweichende Audiodaten: " + output.name)


def main():
    root = Path(__file__).resolve().parents[2]
    source = root / "project/assets/reference/audio"
    target = root / "project/src/client/assets/audio"
    originals = sorted(source.rglob("hog-*.ogg"))
    if not originals or len({file.stem for file in originals}) != len(originals):
        raise ValueError("Keine eindeutige HOG-Soundauswahl gefunden.")
    target.mkdir(parents=True, exist_ok=True)
    for file in originals:
        samples, rate = soundfile.read(file, dtype="int16", always_2d=True)
        output = target / (file.stem + ".wav")
        write_checked(output, samples, rate)
        print(output.name + ": " + str(len(samples)) + " unveränderte PCM-Samples")
    original, rate = soundfile.read(source / "kenney-interface/error_005.ogg", dtype="int16", always_2d=True)
    samples = defeat_sequence(original, rate)
    write_checked(target / "hog-defeat.wav", samples, rate)
    print("hog-defeat.wav: " + str(round(len(samples) / rate, 3)) + " Sekunden Niederlagenfolge")


if __name__ == "__main__":
    main()
