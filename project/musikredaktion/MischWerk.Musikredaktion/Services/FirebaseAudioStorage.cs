using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace MischWerk.Musikredaktion.Services;

internal sealed class StorageWriteRejectedException() : IOException("Die Audioübertragung wurde nicht bestätigt. Die lokale Fassung bleibt erhalten.");

internal sealed class FirebaseAudioStorage(FirebaseOptions _options, FirebaseAuthenticatedTransport _transport)
{
    private const int TransferChunkSize = 8 * 1024 * 1024;
    internal async Task UploadStorageFileAsync(string localPath, string objectPath, string sha256, CancellationToken cancellationToken)
    {
        var info = new FileInfo(localPath);
        string extension = info.Extension.Equals(".mischwerk-tmp", StringComparison.OrdinalIgnoreCase)
            ? Path.GetExtension(Path.GetFileNameWithoutExtension(Path.GetFileNameWithoutExtension(info.Name))) : info.Extension;
        var contentType = ContentTypeFor(extension);
        var startUrl = $"https://firebasestorage.googleapis.com/v0/b/{Uri.EscapeDataString(_options.ResolvedStorageBucket)}/o?name={Uri.EscapeDataString(objectPath)}";
        var metadata = new
        {
            name = objectPath,
            contentType,
            metadata = new Dictionary<string, string> { ["sha256"] = sha256 },
        };

        using var startResponse = await _transport.SendAuthenticatedContentAsync(HttpMethod.Post, startUrl,
            () => JsonContent.Create(metadata), request =>
            {
                request.Headers.TryAddWithoutValidation("X-Goog-Upload-Protocol", "resumable");
                request.Headers.TryAddWithoutValidation("X-Goog-Upload-Command", "start");
                request.Headers.TryAddWithoutValidation("X-Goog-Upload-Header-Content-Length", info.Length.ToString(CultureInfo.InvariantCulture));
                request.Headers.TryAddWithoutValidation("X-Goog-Upload-Header-Content-Type", contentType);
            }, cancellationToken);
        var startJson = await startResponse.Content.ReadAsStringAsync(cancellationToken);
        if (startResponse.StatusCode == HttpStatusCode.Forbidden) throw new StorageWriteRejectedException();
        EnsureStorageSuccess(startResponse.StatusCode, startJson, "Der Upload konnte nicht gestartet werden.");
        if (!startResponse.Headers.TryGetValues("X-Goog-Upload-URL", out var uploadUrls))
            throw new InvalidDataException("Firebase hat keine Upload-Adresse zurückgegeben.");
        var uploadUrl = uploadUrls.FirstOrDefault();
        if (string.IsNullOrWhiteSpace(uploadUrl)) throw new InvalidDataException("Firebase hat eine leere Upload-Adresse zurückgegeben.");
        if (!Uri.TryCreate(uploadUrl, UriKind.Absolute, out var uploadUri)
            || uploadUri.Scheme != Uri.UriSchemeHttps
            || uploadUri.Host != "firebasestorage.googleapis.com")
            throw new InvalidDataException("Firebase hat eine ungültige Upload-Adresse zurückgegeben.");

        await using var stream = new FileStream(localPath, FileMode.Open, FileAccess.Read, FileShare.Read, TransferChunkSize, useAsync: true);
        var buffer = new byte[TransferChunkSize];
        long offset = 0;
        while (offset < info.Length)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var toRead = (int)Math.Min(buffer.Length, info.Length - offset);
            var read = await stream.ReadAsync(buffer.AsMemory(0, toRead), cancellationToken);
            if (read == 0) throw new EndOfStreamException("Die Musikdatei wurde während des Uploads verkürzt.");
            var final = offset + read >= info.Length;
            var chunk = new byte[read];
            Buffer.BlockCopy(buffer, 0, chunk, 0, read);
            using var response = await _transport.SendAuthenticatedContentAsync(HttpMethod.Post, uploadUrl, () =>
            {
                var content = new ByteArrayContent(chunk);
                content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                return content;
            }, request =>
            {
                request.Headers.TryAddWithoutValidation("X-Goog-Upload-Command", final ? "upload, finalize" : "upload");
                request.Headers.TryAddWithoutValidation("X-Goog-Upload-Offset", offset.ToString(CultureInfo.InvariantCulture));
            }, cancellationToken);
            var json = await response.Content.ReadAsStringAsync(cancellationToken);
            if (response.StatusCode == HttpStatusCode.Forbidden) throw new StorageWriteRejectedException();
            EnsureStorageSuccess(response.StatusCode, json, "Die Musikdatei konnte nicht vollständig hochgeladen werden.");
            offset += read;
        }
    }

    internal async Task DownloadStorageFileAsync(string objectPath, string destinationPath, CancellationToken cancellationToken)
    {
        var url = $"https://firebasestorage.googleapis.com/v0/b/{Uri.EscapeDataString(_options.ResolvedStorageBucket)}/o/{Uri.EscapeDataString(objectPath)}?alt=media";
        using var response = await _transport.SendAuthenticatedContentAsync(HttpMethod.Get, url, null, null, cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound)
            throw new FileNotFoundException("Die freigegebene Musikdatei ist auf dem Server nicht mehr vorhanden.");
        EnsureStorageSuccess(response.StatusCode, "", "Die Musikdatei konnte nicht vom Server geladen werden.");
        await using var target = new FileStream(destinationPath, FileMode.Create, FileAccess.Write, FileShare.None, 128 * 1024, useAsync: true);
        await response.Content.CopyToAsync(target, cancellationToken);
    }

    internal async Task DeleteStorageObjectAsync(string objectPath, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(objectPath)) return;
        var url = $"https://firebasestorage.googleapis.com/v0/b/{Uri.EscapeDataString(_options.ResolvedStorageBucket)}/o/{Uri.EscapeDataString(objectPath)}";
        using var response = await _transport.SendAuthenticatedContentAsync(HttpMethod.Delete, url, null, null, cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound) return;
        var json = await response.Content.ReadAsStringAsync(cancellationToken);
        EnsureStorageSuccess(response.StatusCode, json, "Die nicht mehr freigegebene Musikdatei konnte nicht vom Server gelöscht werden.");
    }

    private static string ContentTypeFor(string extension) => extension.ToLowerInvariant() switch
    {
        ".mp3" => "audio/mpeg",
        ".m4a" or ".m4b" or ".m4p" or ".mp4" => "audio/mp4",
        ".aac" => "audio/aac",
        ".flac" => "audio/flac",
        ".wav" => "audio/wav",
        ".wma" => "audio/x-ms-wma",
        ".ogg" or ".oga" => "audio/ogg",
        ".opus" => "audio/opus",
        ".aif" or ".aiff" => "audio/aiff",
        _ => "application/octet-stream",
    };

    internal static void EnsureStorageSuccess(HttpStatusCode statusCode, string responseJson, string message)
    {
        if ((int)statusCode is >= 200 and < 300) return;
        var detail = statusCode switch
        {
            HttpStatusCode.Forbidden => "Die Storage-Regeln verweigern den Zugriff. Prüfe die Firebase Storage-Regeln und die Kontorolle.",
            HttpStatusCode.PaymentRequired => "Cloud Storage ist nicht verfügbar. Prüfe Bucket und Firebase-Abrechnung.",
            HttpStatusCode.NotFound => "Der Cloud-Storage-Bucket oder die Datei wurde nicht gefunden.",
            HttpStatusCode.Unauthorized => "Die Firebase-Anmeldung ist abgelaufen. Melde dich erneut an.",
            _ => message,
        };
        if (statusCode == HttpStatusCode.Forbidden) throw new FirebaseAccessDeniedException(detail);
        throw new InvalidOperationException(detail);
    }

}
