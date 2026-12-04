using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.IO;

namespace MyChannelDeploy.Core;

/// <summary>
/// Built-in FTP transport for the initial migration. Its legacy LIST fallback
/// rejects any line it cannot classify safely, preventing partial listings from
/// ever becoming a deletion plan.
/// </summary>
#pragma warning disable SYSLIB0014 // FTP itself is a deliberate product requirement.
public sealed class FtpWebRequestRemoteTreeReader : IRemoteTreeReader, IRemoteDeploymentWriter
{
    private static readonly Regex UnixDetails = new(
        // A Unix LIST line contains ownership, size and timestamp before the
        // filename.  The previous permissive expression stopped after the
        // first whitespace-delimited field, so a line such as
        // "-rw-r--r-- 1 ftp ftp 92 Oct 06 14:44 app.config" was interpreted
        // as the filename "ftp 92 Oct 06 14:44 app.config".  Requests for
        // that invented path then failed with FTP 550.
        @"^(?<kind>[d-])[-rwxStTs]{9}\s+(?:\d+\s+)?\S+\s+\S+\s+(?<size>\d+)\s+\w{3}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4})\s+(?<name>.+)$",
        RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex DosDetails = new(
        @"^\d{2}-\d{2}-\d{2}\s+\d{2}:\d{2}(?:AM|PM)\s+(?:(?<directory><DIR>)|(?<size>\d+))\s+(?<name>.+)$",
        RegexOptions.CultureInvariant | RegexOptions.Compiled | RegexOptions.IgnoreCase);

    private readonly FtpProfile _profile;
    private readonly string _targetRoot;
    private readonly string _connectionGroupName = $"mychannel-{Guid.NewGuid():N}";

    public FtpWebRequestRemoteTreeReader(FtpProfile profile, string targetRoot)
    {
        _profile = (profile ?? throw new ArgumentNullException(nameof(profile))).Normalize();
        _targetRoot = FtpTargetPath.Validate(targetRoot);
    }

    public async Task<RemoteTree> ReadTreeAsync(CancellationToken cancellationToken)
    {
        var files = new HashSet<string>(StringComparer.Ordinal);
        var directories = new HashSet<string>(StringComparer.Ordinal);
        var fileSizes = new Dictionary<string, long?>(StringComparer.Ordinal);
        var pending = new Stack<string>();
        pending.Push(string.Empty);

        while (pending.TryPop(out var current))
        {
            cancellationToken.ThrowIfCancellationRequested();
            foreach (var entry in await ListDirectoryAsync(current, cancellationToken))
            {
                if (entry.Name is "." or "..")
                {
                    continue;
                }

                var relative = string.IsNullOrEmpty(current) ? entry.Name : $"{current}/{entry.Name}";
                RelativePath.Validate(relative);
                if (entry.IsDirectory)
                {
                    if (directories.Add(relative))
                    {
                        pending.Push(relative);
                    }
                }
                else
                {
                    files.Add(relative);
                    fileSizes[relative] = entry.Size;
                }
            }
        }

        return new RemoteTree(files, directories) { FileSizes = fileSizes };
    }

    public async Task<IReadOnlyList<string>> ListApplicationTargetsAsync(CancellationToken cancellationToken)
    {
        var rootReader = new FtpWebRequestRemoteTreeReader(_profile, "/ftp/placeholder");
        rootReader._listingRoot = "/ftp";
        var entries = await rootReader.ListDirectoryAsync(string.Empty, cancellationToken);
        return entries.Where(e => e.IsDirectory && e.Name is not ("." or ".."))
            .Select(e => FtpTargetPath.Validate("/ftp/" + e.Name)).Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal).ToList();
    }
    private string? _listingRoot;

    public async Task<long?> GetFileSizeAsync(string relativePath, CancellationToken cancellationToken)
    {
        RelativePath.Validate(relativePath);
        try
        {
            var request = CreateRequest(relativePath, WebRequestMethods.Ftp.GetFileSize);
            using var abort = cancellationToken.Register(request.Abort);
        using var response = (FtpWebResponse)await request.GetResponseAsync();
            return response.ContentLength >= 0 ? response.ContentLength : null;
        }
        catch (WebException)
        {
            // SIZE is optional on FTP servers. The caller will therefore read
            // and hash the complete content instead of guessing equality.
            return null;
        }
    }

    public async Task<FileState?> ReadFileStateAsync(string relativePath, CancellationToken cancellationToken)
    {
        RelativePath.Validate(relativePath);
        return await RetryInterruptedPassiveNegotiationAsync(
            keepAlive => ReadFileStateOnceAsync(relativePath, keepAlive, cancellationToken));
    }

    private async Task<FileState?> ReadFileStateOnceAsync(string relativePath, bool keepAlive, CancellationToken cancellationToken)
    {
        var request = CreateRequest(relativePath, WebRequestMethods.Ftp.DownloadFile, keepAlive);
        using var abort = cancellationToken.Register(request.Abort);
        using var response = (FtpWebResponse)await request.GetResponseAsync();
        await using var stream = response.GetResponseStream() ?? throw new IOException("FTP-Datei enthält keinen lesbaren Inhalt.");
        using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
        var buffer = new byte[64 * 1024];
        long size = 0;
        while (true)
        {
            var read = await stream.ReadAsync(buffer, cancellationToken);
            if (read == 0)
            {
                break;
            }

            hash.AppendData(buffer, 0, read);
            size += read;
        }

        return new FileState(size, Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant());
    }

    public async Task EnsureDirectoryAsync(string relativePath, CancellationToken cancellationToken)
    {
        relativePath = RelativePath.Validate(relativePath);
        var parts = relativePath.Split('/');
        for (var count = 1; count <= parts.Length; count++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var directory = string.Join('/', parts.Take(count));
            try
            {
                var request = CreateRequest(directory, WebRequestMethods.Ftp.MakeDirectory);
                using var abort = cancellationToken.Register(request.Abort);
        using var response = (FtpWebResponse)await request.GetResponseAsync();
            }
            catch (WebException)
            {
                // The common FTP response for "already exists" is also 550.
                // Treat it as success only after a typed follow-up directory
                // listing proves that this path is in fact a directory.
                if (!await CanReadDirectoryAsync(directory, cancellationToken))
                {
                    throw;
                }
            }
        }
    }

    public async Task UploadFileAsync(string relativePath, string localFile, CancellationToken cancellationToken)
    {
        relativePath = RelativePath.Validate(relativePath);
        ArgumentException.ThrowIfNullOrWhiteSpace(localFile);
        try
        {
            await RetryInterruptedPassiveNegotiationAsync(
                keepAlive => UploadFileOnceAsync(relativePath, localFile, keepAlive, cancellationToken));
        }
        catch (WebException exception) when (IsFilenameRejected(exception))
        {
            // Some FTP servers return 553 for a stale or exhausted persistent
            // upload session even when the path is valid. Retry precisely once
            // on a new connection. The server state is updated by the caller
            // only after this method succeeds, so a failed first attempt can
            // never be mistaken for a completed upload.
            await RetryInterruptedPassiveNegotiationAsync(
                keepAlive => UploadFileOnceAsync(relativePath, localFile, keepAlive: false, cancellationToken));
        }
    }

    private async Task UploadFileOnceAsync(string relativePath, string localFile, bool keepAlive, CancellationToken cancellationToken)
    {
        await using var input = new FileStream(localFile, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, bufferSize: 64 * 1024, useAsync: true);
        var request = CreateRequest(relativePath, WebRequestMethods.Ftp.UploadFile, keepAlive);
        using var abort = cancellationToken.Register(request.Abort);
        await using (var output = await request.GetRequestStreamAsync())
        {
            await input.CopyToAsync(output, 64 * 1024, cancellationToken);
        }

        using var response = (FtpWebResponse)await request.GetResponseAsync();
    }

    public async Task DeleteFileAsync(string relativePath, CancellationToken cancellationToken)
    {
        relativePath = RelativePath.Validate(relativePath);
        try
        {
            var request = CreateRequest(relativePath, WebRequestMethods.Ftp.DeleteFile);
            using var abort = cancellationToken.Register(request.Abort);
        using var response = (FtpWebResponse)await request.GetResponseAsync();
        }
        catch (WebException)
        {
            if (await EntryExistsAsync(relativePath, isDirectory: false, cancellationToken))
            {
                throw;
            }

            // Another process removed it after the plan was created.
        }
    }

    public async Task DeleteDirectoryAsync(string relativePath, CancellationToken cancellationToken)
    {
        relativePath = RelativePath.Validate(relativePath);
        try
        {
            var request = CreateRequest(relativePath, WebRequestMethods.Ftp.RemoveDirectory);
            using var abort = cancellationToken.Register(request.Abort);
        using var response = (FtpWebResponse)await request.GetResponseAsync();
        }
        catch (WebException deleteException)
        {
            if (!await EntryExistsAsync(relativePath, isDirectory: true, cancellationToken))
            {
                return; // Another process already removed it.
            }

            var remaining = await ListDirectoryAsync(relativePath, cancellationToken);
            var visible = remaining.Where(entry => entry.Name is not "." and not "..").Select(entry => entry.Name).Take(3).ToList();
            var reason = visible.Count > 0
                ? $"Der Ordner ist nicht leer ({string.Join(", ", visible)}{(remaining.Count > visible.Count ? " …" : string.Empty)})."
                : "Der Ordner ist leer, aber der FTP-Server verweigert das Löschen.";
            throw new IOException($"FTP-Ordner konnte nicht gelöscht werden: {relativePath}. {reason}", deleteException);
        }
    }

    private async Task<IReadOnlyList<RemoteDirectoryEntry>> ListDirectoryAsync(string relativeDirectory, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrEmpty(relativeDirectory))
        {
            RelativePath.Validate(relativeDirectory);
        }

        return await RetryInterruptedPassiveNegotiationAsync(
            keepAlive => ListDirectoryOnceAsync(relativeDirectory, keepAlive, cancellationToken));
    }

    private async Task<IReadOnlyList<RemoteDirectoryEntry>> ListDirectoryOnceAsync(string relativeDirectory, bool keepAlive, CancellationToken cancellationToken)
    {
        var request = CreateRequest(relativeDirectory, WebRequestMethods.Ftp.ListDirectoryDetails, keepAlive);
        using var abort = cancellationToken.Register(request.Abort);
        using var response = (FtpWebResponse)await request.GetResponseAsync();
        await using var stream = response.GetResponseStream() ?? throw new IOException("FTP-Ordner enthält keine lesbare Liste.");
        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: false);
        var entries = new List<RemoteDirectoryEntry>();
        while (await reader.ReadLineAsync(cancellationToken) is { } line)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (string.IsNullOrWhiteSpace(line))
            {
                continue;
            }

            entries.Add(ParseDirectoryDetails(line));
        }

        return entries;
    }

    private static async Task<T> RetryInterruptedPassiveNegotiationAsync<T>(Func<bool, Task<T>> operation)
    {
        try
        {
            return await operation(true);
        }
        catch (WebException exception) when (IsRetryableDataChannelFailure(exception))
        {
            // A 227 occurs before the data command and a transient 425 can
            // occur when the server is still closing its preceding data
            // channel. Both operations are safe to retry once on a new
            // control connection. The short pause prevents an immediate
            // repeat against a server that is still releasing the channel.
            if (IsDataConnectionRejected(exception))
            {
                await Task.Delay(TimeSpan.FromMilliseconds(300));
            }

            return await operation(false);
        }
    }

    private static async Task RetryInterruptedPassiveNegotiationAsync(Func<bool, Task> operation)
    {
        try
        {
            await operation(true);
        }
        catch (WebException exception) when (IsRetryableDataChannelFailure(exception))
        {
            if (IsDataConnectionRejected(exception))
            {
                await Task.Delay(TimeSpan.FromMilliseconds(300));
            }

            await operation(false);
        }
    }

    private async Task<bool> CanReadDirectoryAsync(string relativeDirectory, CancellationToken cancellationToken)
    {
        try
        {
            _ = await ListDirectoryAsync(relativeDirectory, cancellationToken);
            return true;
        }
        catch (WebException)
        {
            return false;
        }
    }

    private async Task<bool> EntryExistsAsync(string relativePath, bool isDirectory, CancellationToken cancellationToken)
    {
        var slash = relativePath.LastIndexOf('/');
        var parent = slash < 0 ? string.Empty : relativePath[..slash];
        var name = slash < 0 ? relativePath : relativePath[(slash + 1)..];
        var entries = await ListDirectoryAsync(parent, cancellationToken);
        return entries.Any(entry => entry.Name == name && entry.IsDirectory == isDirectory);
    }

    private FtpWebRequest CreateRequest(string relativePath, string method, bool keepAlive = true)
    {
        var request = (FtpWebRequest)WebRequest.Create(BuildUri(relativePath));
        request.Method = method;
        request.Credentials = new NetworkCredential(_profile.User, _profile.Password);
        request.UseBinary = true;
        request.UsePassive = true;
        request.ConnectionGroupName = _connectionGroupName;
        // The scanner performs SIZE first and, when required, downloads the
        // complete file to hash it.  Closing the FTP control connection after
        // every one of those requests turned a 408-file scan into hundreds of
        // fresh logins.  Reusing the authenticated connection preserves the
        // required full comparison without that round-trip overhead.
        request.KeepAlive = keepAlive;
        request.Timeout = 20_000;
        request.ReadWriteTimeout = 20_000;
        return request;
    }

    private static bool IsFilenameRejected(WebException exception) =>
        exception.Response is FtpWebResponse { StatusCode: (FtpStatusCode)553 };

    private static bool IsPassiveNegotiationInterrupted(WebException exception) =>
        exception.Response is FtpWebResponse { StatusCode: (FtpStatusCode)227 }
        || exception.Message.StartsWith("The remote server returned an error: 227", StringComparison.OrdinalIgnoreCase);

    private static bool IsDataConnectionRejected(WebException exception) =>
        exception.Response is FtpWebResponse { StatusCode: (FtpStatusCode)425 }
        || exception.Message.Contains("(425)", StringComparison.Ordinal)
        || exception.Message.Contains("Can't open data connection", StringComparison.OrdinalIgnoreCase);

    private static bool IsRetryableDataChannelFailure(WebException exception) =>
        IsPassiveNegotiationInterrupted(exception) || IsDataConnectionRejected(exception);

    private Uri BuildUri(string relativePath)
    {
        var segments = $"{_listingRoot ?? _targetRoot}/{relativePath}".Split('/', StringSplitOptions.RemoveEmptyEntries)
            .Select(Uri.EscapeDataString);
        var builder = new UriBuilder(Uri.UriSchemeFtp, _profile.Server, _profile.Port, string.Join('/', segments));
        return builder.Uri;
    }

    internal static RemoteDirectoryEntry ParseDirectoryDetails(string line)
    {
        var unix = UnixDetails.Match(line);
        if (unix.Success)
        {
            return CreateEntry(unix.Groups["name"].Value, unix.Groups["kind"].Value == "d", ParseSize(unix.Groups["size"].Value, line), line);
        }

        var dos = DosDetails.Match(line);
        if (dos.Success)
        {
            return CreateEntry(dos.Groups["name"].Value, dos.Groups["directory"].Success, ParseSize(dos.Groups["size"].Value, line), line);
        }

        throw new InvalidDataException($"FTP-LIST-Ausgabe enthält einen nicht sicher einordenbaren Eintrag: {line}");
    }

    private static long? ParseSize(string source, string line)
    {
        if (string.IsNullOrEmpty(source))
        {
            return null;
        }

        if (!long.TryParse(source, out var size) || size < 0)
        {
            throw new InvalidDataException($"FTP-LIST-Ausgabe enthält eine ungültige Dateigröße: {line}");
        }

        return size;
    }

    private static RemoteDirectoryEntry CreateEntry(string name, bool isDirectory, long? size, string source)
    {
        if (name is "." or "..")
        {
            return new RemoteDirectoryEntry(name, isDirectory, size);
        }

        if (string.IsNullOrWhiteSpace(name) || name.Contains('/') || name.Contains('\\'))
        {
            throw new InvalidDataException($"FTP-LIST-Ausgabe enthält einen unsicheren Namen: {source}");
        }

        return new RemoteDirectoryEntry(name, isDirectory, isDirectory ? null : size);
    }

    internal sealed record RemoteDirectoryEntry(string Name, bool IsDirectory, long? Size);
}
#pragma warning restore SYSLIB0014
