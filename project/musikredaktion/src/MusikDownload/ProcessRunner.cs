using System.Diagnostics;
using System.Text;

namespace MischWerk.MusikDownload;

public sealed class ProcessRunner
{
    public async Task<int> RunAsync(string executable, IEnumerable<string> arguments, Action<string, bool> onLine, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        var start = new ProcessStartInfo(executable)
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
            WorkingDirectory = Path.GetDirectoryName(executable)!
        };
        foreach (var argument in arguments) start.ArgumentList.Add(argument);
        start.Environment["PYTHONIOENCODING"] = "utf-8";
        start.Environment["PYTHONUTF8"] = "1";
        start.Environment["DENO_NO_UPDATE_CHECK"] = "1";
        using var process = new Process { StartInfo = start };
        if (!process.Start()) throw new DownloadException("Das benötigte Hilfsprogramm konnte nicht gestartet werden.");
        using var lifetime = ProcessLifetimeJob.TryAttach(process);
        using var registration = cancellationToken.Register(() =>
        {
            lifetime?.Dispose();
            try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
        });
        async Task ReadAsync(StreamReader reader, bool error)
        {
            try
            {
                while (await reader.ReadLineAsync().ConfigureAwait(false) is { } line) onLine(line, error);
            }
            catch
            {
                // A protocol/parser failure must not leave the producer blocked on a full pipe.
                lifetime?.Dispose();
                try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
                catch (InvalidOperationException) { }
                catch (System.ComponentModel.Win32Exception) { }
                throw;
            }
        }
        var stdout = ReadAsync(process.StandardOutput, false);
        var stderr = ReadAsync(process.StandardError, true);
        async Task WaitForParentAsync()
        {
            await process.WaitForExitAsync().ConfigureAwait(false);
            lifetime?.Dispose();
        }
        try
        {
            await Task.WhenAll(stdout, stderr, WaitForParentAsync()).ConfigureAwait(false);
            cancellationToken.ThrowIfCancellationRequested();
            return process.ExitCode;
        }
        finally
        {
            try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
        }
    }
}
