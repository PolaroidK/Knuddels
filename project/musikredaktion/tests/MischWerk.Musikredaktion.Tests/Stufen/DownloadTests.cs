namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 3, Einheit download: Download-Engine und Download-Fenster.</summary>
[Trait(Kategorie.Name, Kategorie.Download)]
public sealed class DownloadTests
{
    [Fact(DisplayName = "Links, Playlists, Metadaten und MP3-Ausgabe des Downloads verhalten sich wie vorgesehen")]
    public void Engine() => Pruefhost.Ausfuehren(global::Program.Faelle.DownloadEngine);

    [Fact(DisplayName = "Das Download-Fenster nimmt Links an und startet erst ausdrücklich")]
    public void Fenster() => Pruefhost.Eigenprozess("--download-fenster");
}
