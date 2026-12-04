using System.Diagnostics;

/// <summary>Pfade des Live Studios und das vom Bereich bereitgestellte FFmpeg der Messungen.</summary>
internal static class StudioTestPaths
{
    private static readonly string Workspace = FindWorkspace();
    private static readonly Lazy<string> PreparedFfmpeg = new(PrepareFfmpeg);
    internal static string AreaDirectory { get; } = Path.Combine(Workspace, "project", "live-studio");
    internal static string SourceDirectory { get; } = Path.Combine(AreaDirectory, "src");
    internal static string BuildDirectory { get; } = Path.Combine(Workspace, "build", "live-studio");

    /// <summary>FFmpeg aus build/live-studio/ffmpeg-runtime; fehlt es, bereitet scripts/prepare-ffmpeg.ps1 es geprüft vor.</summary>
    internal static string Ffmpeg => PreparedFfmpeg.Value;

    private static string PrepareFfmpeg()
    {
        var ffmpeg = Path.Combine(BuildDirectory, "ffmpeg-runtime", "ffmpeg.exe");
        if (File.Exists(ffmpeg)) return ffmpeg;
        var start = new ProcessStartInfo("pwsh", ["-NoProfile", "-File", Path.Combine(AreaDirectory, "scripts", "prepare-ffmpeg.ps1")])
            { WorkingDirectory = AreaDirectory, UseShellExecute = false, CreateNoWindow = true };
        using var process = Process.Start(start)!;
        process.WaitForExit();
        if (process.ExitCode != 0 || !File.Exists(ffmpeg))
            throw new InvalidOperationException("Das geprüfte FFmpeg der Messungen fehlt; npm run ffmpeg:prepare ist fehlgeschlagen.");
        return ffmpeg;
    }

    private static string FindWorkspace()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            var source = Path.Combine(directory.FullName, "project", "live-studio", "src", "broadcast.js");
            if (File.Exists(source)) return directory.FullName;
        }
        throw new InvalidOperationException("Der Live-Studio-Projektordner wurde nicht gefunden.");
    }
}
