using MischWerk.MusikSchnitt;
internal static class TestAudioDecoder
{
    internal static async Task<float[]> DecodeAsync(AudioEngine audio, string path)
    {
        using var decoded = await audio.DecodeToTemporaryAsync(path);
        if (decoded.Length > 16000 * 120) throw new InvalidOperationException("Nur kleine synthetische Audiostücke vollständig vergleichen.");
        return decoded.Read(0, checked((int)decoded.Length));
    }
}
