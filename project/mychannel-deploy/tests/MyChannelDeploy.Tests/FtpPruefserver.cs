using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;

namespace MyChannelDeploy.Tests;

/// <summary>
/// Isolierter FTP-Server nur auf 127.0.0.1 für den Grundtest: ein synthetisches Konto (fixture/only-fixture), passive
/// Datenverbindungen und genau die Befehle, die MyChannel Deploy verwendet. Alle Pfade bleiben unter dem Wurzelordner;
/// ein Fehler beantwortet den Befehl mit 550 und beendet die Sitzung.
/// </summary>
internal sealed class FtpPruefserver : IAsyncDisposable
{
    private readonly TcpListener listener = new(IPAddress.Loopback, 0);
    private readonly CancellationTokenSource stop = new();
    private readonly List<Task> sessions = [];
    private readonly Task accepting;
    private readonly string root;

    public FtpPruefserver(string rootDirectory)
    {
        root = Path.GetFullPath(rootDirectory).TrimEnd(Path.DirectorySeparatorChar);
        listener.Start();
        accepting = AcceptAsync();
    }

    public int Port => ((IPEndPoint)listener.LocalEndpoint).Port;

    public async ValueTask DisposeAsync()
    {
        await stop.CancelAsync();
        listener.Stop();
        await accepting;
        Task[] running;
        lock (sessions) running = [.. sessions];
        await Task.WhenAll(running).WaitAsync(TimeSpan.FromSeconds(5));
        stop.Dispose();
    }

    private async Task AcceptAsync()
    {
        try
        {
            while (true)
            {
                var client = await listener.AcceptTcpClientAsync(stop.Token);
                lock (sessions) sessions.Add(Task.Run(() => SessionAsync(client)));
            }
        }
        catch (Exception error) when (error is OperationCanceledException or ObjectDisposedException or SocketException) { }
    }

    private async Task SessionAsync(TcpClient client)
    {
        using var connection = client;
        var stream = client.GetStream();
        using var reader = new StreamReader(stream, Encoding.UTF8);
        using var writer = new StreamWriter(stream, new UTF8Encoding(false)) { NewLine = "\r\n", AutoFlush = true };
        Task Reply(string text) => writer.WriteLineAsync(text);
        var cwd = "/";
        var userOk = false;
        var authenticated = false;
        TcpListener? data = null;
        try
        {
            await Reply("220 Synthetic fixture");
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(stop.Token);
            timeout.CancelAfter(TimeSpan.FromSeconds(20));
            while (await reader.ReadLineAsync(timeout.Token) is { } line)
            {
                var trimmed = line.Trim();
                var space = trimmed.IndexOf(' ');
                var command = (space < 0 ? trimmed : trimmed[..space]).ToUpperInvariant();
                var argument = space < 0 ? "" : trimmed[(space + 1)..];
                switch (command)
                {
                    case "USER": userOk = argument == "fixture"; await Reply("331 Password required"); break;
                    case "PASS":
                        authenticated = userOk && argument == "only-fixture";
                        await Reply(authenticated ? "230 Logged in" : "530 Invalid synthetic account");
                        break;
                    case var _ when !authenticated: await Reply("530 Login required"); break;
                    case "QUIT": await Reply("221 Goodbye"); return;
                    case "SYST": await Reply("215 UNIX Type: L8"); break;
                    case "PWD": await Reply("257 \"" + cwd + "\""); break;
                    case "TYPE" or "OPTS": await Reply("200 Accepted"); break;
                    case "CWD": Resolve(cwd, argument); cwd = Normalize(cwd, argument); await Reply("250 Directory changed"); break;
                    case "PASV":
                        data?.Stop();
                        data = new TcpListener(IPAddress.Loopback, 0);
                        data.Start(1);
                        var port = ((IPEndPoint)data.LocalEndpoint).Port;
                        await Reply($"227 Entering Passive Mode (127,0,0,1,{port / 256},{port % 256})");
                        break;
                    case "SIZE": await Reply("213 " + new FileInfo(Resolve(cwd, argument)).Length); break;
                    case "LIST" or "RETR" or "STOR":
                        var path = Resolve(cwd, argument);
                        byte[] payload = command switch
                        {
                            "LIST" => Encoding.UTF8.GetBytes(string.Concat(new DirectoryInfo(path).EnumerateFileSystemInfos()
                                .OrderBy(entry => entry.Name, StringComparer.Ordinal)
                                .Select(entry => entry is DirectoryInfo
                                    ? $"drwxr-xr-x 1 ftp ftp 0 Jan 01 12:00 {entry.Name}\r\n"
                                    : $"-rw-r--r-- 1 ftp ftp {((FileInfo)entry).Length} Jan 01 12:00 {entry.Name}\r\n"))),
                            "RETR" => File.ReadAllBytes(path),
                            _ => [],
                        };
                        if (data is null) throw new IOException("Keine passive Datenverbindung angefordert.");
                        await Reply("150 Data connection");
                        using (var accept = new CancellationTokenSource(TimeSpan.FromSeconds(15)))
                        using (var socket = await data.AcceptTcpClientAsync(accept.Token))
                        {
                            var channel = socket.GetStream();
                            if (command == "STOR")
                            {
                                await using var output = new FileStream(path, FileMode.Create, FileAccess.Write);
                                await channel.CopyToAsync(output, timeout.Token);
                            }
                            else await channel.WriteAsync(payload, timeout.Token);
                        }
                        data.Stop();
                        data = null;
                        await Reply("226 Transfer complete");
                        break;
                    case "MKD":
                        var directory = Resolve(cwd, argument);
                        if (Directory.Exists(directory) || File.Exists(directory)) throw new IOException("Ordner besteht bereits.");
                        Directory.CreateDirectory(directory);
                        await Reply("257 Created");
                        break;
                    case "DELE":
                        var file = Resolve(cwd, argument);
                        if (!File.Exists(file)) throw new FileNotFoundException("Datei fehlt.");
                        File.Delete(file);
                        await Reply("250 Deleted");
                        break;
                    case "RMD": Directory.Delete(Resolve(cwd, argument), recursive: false); await Reply("250 Removed"); break;
                    default: await Reply("502 Unsupported synthetic command"); break;
                }
            }
        }
        catch (Exception error) when (error is IOException or UnauthorizedAccessException or SocketException or OperationCanceledException)
        {
            try { await Reply("550 Synthetic operation failed"); } catch (Exception closed) when (closed is IOException or ObjectDisposedException) { }
        }
        finally { data?.Stop(); }
    }

    /// <summary>Wie posixpath.normpath(posixpath.join(cwd, argument)) mit URL-Dekodierung.</summary>
    private static string Normalize(string cwd, string argument)
    {
        var decoded = Uri.UnescapeDataString(argument);
        var combined = decoded.StartsWith('/') ? decoded : cwd.TrimEnd('/') + "/" + decoded;
        var parts = new List<string>();
        foreach (var part in combined.Split('/', StringSplitOptions.RemoveEmptyEntries))
        {
            if (part == ".") continue;
            if (part == "..") { if (parts.Count > 0) parts.RemoveAt(parts.Count - 1); continue; }
            parts.Add(part);
        }
        return "/" + string.Join('/', parts);
    }

    private string Resolve(string cwd, string argument)
    {
        var relative = Normalize(cwd, argument).TrimStart('/');
        var path = Path.GetFullPath(Path.Combine(root, relative));
        if (path != root && !path.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new IOException("Ungültiger Prüfpfad.");
        return path;
    }
}
