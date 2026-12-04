using System.IO;
using Aufbereitung;
using MischWerk.MusikSchnitt;

namespace MischWerk.Musikredaktion.Services;

// Fachregel des Musikschnitts: Ein echter Schnitt behält den vorhandenen Prüf-
// und Gainstand seiner Quelle, wenn die Angaben unverändert übernommen werden.
internal static class SchnittExport
{
    internal static async Task ExportPreservingStateAsync(SchnittWorkspace workspace, IReadOnlyList<TrackAnalysis> tracks,
        string outputFolder, string dataRoot)
    {
        // Den gespeicherten Bearbeitungsstand außerhalb des Oberflächenkontexts lesen.
        var known = await Task.Run(() => { var cache = ProcessingCache.For(dataRoot); return tracks.ToDictionary(track => track.FilePath, track => cache.Find(track.SourceHash)); });
        await workspace.ExportAsync(tracks, outputFolder, replaceMp3Sources: true);
        foreach (var (path, stamp) in known)
            if (stamp is not null && File.Exists(path)) await SharedAudioMetadata.RememberCutAsync(path, stamp);
    }
}
