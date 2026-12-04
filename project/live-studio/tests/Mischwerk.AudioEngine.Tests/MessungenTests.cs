using Xunit.Abstractions;

/// <summary>Stufe 2: Der Sendemix aus Musik und Mikrofon entsteht mit echtem DSP und dem echten FFmpeg-Sendefilter.</summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class SendemixGrundtest(ITestOutputHelper output)
{
    [Fact(DisplayName = "Sendemix mit Musikabsenkung, Originalpegel und Begrenzer bleibt unabhängig von der lokalen Abhöre")]
    public async Task Sendemix() => Messprotokoll.Schreiben(output, await RadioAudioMeasurements.RunAsync());
}

/// <summary>Stufe 3: Eigenheiten der Audioengine (Mikrofontakt, Abhörgeräte, Jingle-Abhöre, Ramp-Dateiuhr).</summary>
[Trait(Kategorie.Name, Kategorie.AudioEngine)]
public sealed class AudioEngineTests(ITestOutputHelper output)
{
    [Fact(DisplayName = "Mikrofon und Musik liegen auf derselben Audiozeit; die Absenkung folgt dem tatsächlichen Signal")]
    public async Task Mikrofontakt() => Messprotokoll.Schreiben(output, await MicrophoneTimingMeasurements.RunAsync());

    [Fact(DisplayName = "Ausfall und Wiederkehr des Abhörgeräts halten Decks und Stream nicht an")]
    public async Task Abhoergeraete() => Messprotokoll.Schreiben(output, await MonitorResilienceMeasurements.RunAsync());

    [Fact(DisplayName = "Die lokale Jingle-Stummschaltung wirkt nur auf die Abhöre, nicht auf den Stream")]
    public async Task JingleAbhoere() => Messprotokoll.Schreiben(output, await JingleMonitorMeasurements.RunAsync());

    [Fact(DisplayName = "Die NAudio-Dateiuhr stimmt mit FFmpeg und der kanonischen Ramp-Zeitbasis überein, auch nach Seek")]
    public void RampDateiuhr() => Messprotokoll.Schreiben(output, RampTimingMeasurements.Verify());
}
