namespace MischWerk.MusikSchnitt;

// Aufbereitung der Analyse für die Anzeige: Wellenform und verständliche
// deutsche Bezeichnungen der YAMNet-Geräuschklassen.
internal sealed class AnalysisPresentation
{
    readonly string[] labels;

    internal AnalysisPresentation(string assets)
    {
        string map = Path.Combine(assets, "yamnet_class_map.csv");
        labels = File.Exists(map) ? File.ReadAllLines(map).Skip(1).Select(line => line[(line.IndexOf(',', line.IndexOf(',') + 1) + 1)..].Trim('"')).ToArray() : Enumerable.Range(0, 521).Select(i => $"Geräusch {i}").ToArray();
    }

    internal string TranslateNoise(int index) => index switch
    {
        >= 294 and <= 347 => "Fahrzeug, Motor oder Verkehr",
        279 => "Wind am Mikrofon",
        >= 280 and <= 291 => "Regen, Wasser oder Naturgeräusch",
        >= 67 and <= 131 => "Tier- oder Naturlaut",
        >= 382 and <= 397 => "Klingeln, Alarm oder Sirene",
        >= 420 and <= 430 => "Knall oder Explosion",
        >= 507 and <= 515 => "Rauschen, Brummen oder Verzerrung",
        6 or 7 or 8 or 9 or 10 or 11 => "Ruf oder Schrei",
        >= 13 and <= 18 => "Lachen",
        _ => index < labels.Length ? labels[index] : "ungewöhnliches Geräusch"
    };

    internal static float[] MakePeaks(AudioSamples wave, CancellationToken ct)
    {
        const int bins = 1800, blockSize = 64000;
        long length = wave.Length;
        float[] peaks = new float[bins];
        for (long start = 0; start < length; start += blockSize)
        {
            ct.ThrowIfCancellationRequested();
            float[] samples = wave.Read(start, (int)Math.Min(blockSize, length - start));
            for (int index = 0; index < samples.Length; index++)
            {
                // Entspricht den bisherigen ganzzahlig gerundeten Intervallgrenzen.
                int bin = (int)Math.Min(bins - 1, ((start + index + 1) * bins - 1) / length);
                peaks[bin] = Math.Min(1, Math.Max(peaks[bin], Math.Abs(samples[index])));
            }
        }
        return peaks;
    }
}
