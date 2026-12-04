using System.Security.Cryptography;
using System.Text.Json;

namespace Aufbereitung;

// Atomares Schreiben, Anhängen an Journale, Wiederholung bei Dateisperren und Hashing.
public static class AtomicFileStore
{
    static long bytesWritten;
    internal static long BytesWritten => Interlocked.Read(ref bytesWritten);
    internal static void ResetWriteMetrics() => Interlocked.Exchange(ref bytesWritten, 0);
    public static string Hash(string path)
    {
        using var timing = PerformanceTrace.Measure("Hash", path);
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        return Convert.ToHexString(SHA256.HashData(stream));
    }
    public static void WriteJson<T>(string path, T data, CancellationToken token = default)
    {
        WriteAtomic(path, JsonSerializer.SerializeToUtf8Bytes(data, new JsonSerializerOptions { WriteIndented = true }), token);
    }
    internal static void WriteAtomic(string path, byte[] bytes, CancellationToken token = default)
    {
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        string temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None))
            { stream.Write(bytes); stream.Flush(true); }
            RetrySharingViolation(path, () => System.IO.File.Move(temp, path, true), token);
            Interlocked.Add(ref bytesWritten, bytes.Length);
        }
        finally { if (System.IO.File.Exists(temp)) System.IO.File.Delete(temp); }
    }
    internal static void RetrySharingViolation(string targetPath, Action operation, CancellationToken token = default, Action? retrying = null)
    {
        var elapsed = System.Diagnostics.Stopwatch.StartNew(); int attempt = 0;
        while (true)
        {
            token.ThrowIfCancellationRequested();
            try { operation(); return; }
            catch (IOException ex) when (IsSharingViolation(ex) && elapsed.Elapsed < TimeSpan.FromSeconds(10)) { }
            catch (UnauthorizedAccessException) when (IsTargetLocked(targetPath) && elapsed.Elapsed < TimeSpan.FromSeconds(10)) { }
            retrying?.Invoke();
            int wait = Math.Min(1000, 100 * (1 << Math.Min(attempt++, 4)));
            wait = Math.Max(1, Math.Min(wait, 10000 - (int)elapsed.ElapsedMilliseconds));
            if (token.WaitHandle.WaitOne(wait)) token.ThrowIfCancellationRequested();
        }
    }
    internal static void AppendJsonLine<T>(string path, T value, CancellationToken token = default)
    {
        byte[] json = JsonSerializer.SerializeToUtf8Bytes(value);
        byte[] line = new byte[json.Length + 1]; Buffer.BlockCopy(json, 0, line, 0, json.Length); line[^1] = (byte)'\n';
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
        RetrySharingViolation(path, () =>
        {
                using var stream = new FileStream(path, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.Read);
                long end = stream.Length;
                if (end > 0) { stream.Position = end - 1; if (stream.ReadByte() != '\n') { stream.Position = end; stream.WriteByte((byte)'\n'); end++; } }
                stream.Position = end; stream.Write(line); stream.Flush(true); Interlocked.Add(ref bytesWritten, line.Length);
        }, token);
    }
    internal static void ClearAppendLog(string path) => WriteAtomic(path, []);
    // ReplaceFile meldet einen blockierten Zielaustausch auch als
    // ERROR_UNABLE_TO_REMOVE_REPLACED (1175), obwohl die Datei existiert.
    internal static bool IsSharingViolation(IOException exception) => (exception.HResult & 0xFFFF) is 32 or 33 or 1175;
    static bool IsTargetLocked(string path)
    {
        if (!File.Exists(path)) return false;
        try { using var probe = new FileStream(path, FileMode.Open, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete); return false; }
        catch (IOException ex) when (IsSharingViolation(ex)) { return true; }
        catch (UnauthorizedAccessException) { return false; }
    }
}
