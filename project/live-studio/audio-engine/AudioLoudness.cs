namespace Mischwerk.AudioEngine;

internal sealed class KWeighting
{
    private sealed class Filter(double b0, double b1, double b2, double a1, double a2)
    {
        private double z1;
        private double z2;

        public double Process(double sample)
        {
            var result = b0 * sample + z1;
            z1 = b1 * sample - a1 * result + z2;
            z2 = b2 * sample - a2 * result;
            return result;
        }
    }

    private readonly Filter shelf;
    private readonly Filter highPass;

    public KWeighting(int sampleRate)
    {
        var k = Math.Tan(Math.PI * 1681.974450955533 / sampleRate);
        const double q = 0.7071752369554196;
        var vh = Math.Pow(10, 3.999843853973347 / 20);
        var vb = Math.Pow(vh, 0.4996667741545416);
        var a0 = 1 + k / q + k * k;

        shelf = new Filter(
            (vh + vb * k / q + k * k) / a0,
            2 * (k * k - vh) / a0,
            (vh - vb * k / q + k * k) / a0,
            2 * (k * k - 1) / a0,
            (1 - k / q + k * k) / a0);

        k = Math.Tan(Math.PI * 38.13547087602444 / sampleRate);
        const double highPassQ = 0.5003270373238773;
        a0 = 1 + k / highPassQ + k * k;
        highPass = new Filter(
            1,
            -2,
            1,
            2 * (k * k - 1) / a0,
            (1 - k / highPassQ + k * k) / a0);
    }

    public double Process(double sample) => highPass.Process(shelf.Process(sample));
}

internal sealed class LoudnessMeter
{
    private readonly KWeighting weighting;
    private readonly double[] powers;
    private int index;
    private int count;
    private double total;

    public LoudnessMeter(int sampleRate, int frames = 300)
    {
        weighting = new KWeighting(sampleRate);
        powers = new double[frames];
    }

    public double Lufs => count == 0 ? -90 : -0.691 + 10 * Math.Log10(Math.Max(1e-12, total / count));

    public double AddFrame(ReadOnlySpan<float> samples)
    {
        double sum = 0;
        foreach (var sample in samples)
        {
            var weighted = weighting.Process(sample);
            sum += weighted * weighted;
        }

        var power = sum / Math.Max(1, samples.Length);
        total += power - powers[index];
        powers[index] = power;
        index = (index + 1) % powers.Length;
        count = Math.Min(count + 1, powers.Length);
        return Lufs;
    }
}

internal sealed class SpeechDynamics
{
    private readonly LoudnessMeter detector = new(48000, 40);
    private readonly LoudnessMeter meter = new(48000);
    private double levelGainDb = double.NaN;
    private float compressorGain = 1;
    private float limiterGain = 1;

    public double ShortTermLufs => meter.Lufs;
    public double AdaptiveGainDb => levelGainDb;

    public void Process(Span<float> samples)
    {
        double power = 0;
        foreach (var value in samples)
        {
            power += value * value;
        }

        var db = 10 * Math.Log10(Math.Max(1e-12, power / samples.Length));
        const double thresholdDbfs = -24;
        const double makeupDb = 6;
        var reductionDb = Math.Max(0, db + -thresholdDbfs) * (1 - 1d / 3);
        var desiredCompressor = (float)Math.Pow(10, (makeupDb - reductionDb) / 20);
        for (var i = 0; i < samples.Length; i++)
        {
            var seconds = desiredCompressor < compressorGain ? 0.005 : 0.12;
            compressorGain += (desiredCompressor - compressorGain)
                * (float)(1 - Math.Exp(-1 / (48000 * seconds)));
            samples[i] *= compressorGain;
        }

        var measured = detector.AddFrame(samples);
        // −18 LUFS stream target, with up to +36 dB for quiet speech.
        var desiredGain = Math.Clamp(-18 - measured, -24, 36);
        var oldGain = double.IsNaN(levelGainDb) ? desiredGain - 2 : levelGainDb;
        levelGainDb = double.IsNaN(levelGainDb)
            ? oldGain
            : levelGainDb + (desiredGain - levelGainDb)
                * (1 - Math.Exp(-0.01 / (desiredGain < levelGainDb ? 0.05 : 0.3)));

        var peak = 0f;
        for (var i = 0; i < samples.Length; i++)
        {
            var frameGainDb = oldGain + (levelGainDb - oldGain) * (i + 1d) / samples.Length;
            samples[i] *= (float)Math.Pow(10, frameGainDb / 20);
            peak = Math.Max(peak, Math.Abs(samples[i]));
        }

        const float limit = 0.70794578f; // −3 dBFS vor der gleichleistenden Mono-Verteilung auf Stereo.
        var required = Math.Min(1, limit / Math.Max(limit, peak));
        limiterGain = required < limiterGain
            ? required
            : Math.Min(required, limiterGain + (1 - limiterGain) * 0.09516258f);
        for (var i = 0; i < samples.Length; i++)
        {
            samples[i] *= limiterGain;
        }

        meter.AddFrame(samples);
    }
}
