using System.IO;
using System.Net;
using System.Security.Cryptography;
using Aufbereitung;
using Aufbereitung.Audio;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task SharedMp3ProtocolAuditAsync()
    {
        string saved = AppPaths.DataRoot, root = Path.Combine(_root, "Stabile gemeinsame MP3-Kennung");
        try
        {
            AppPaths.UseDataRoot(Path.Combine(root, "Profil"));
            string fixture = TestAudio(Path.Combine(root, "Vorlage"), "Taggrenzen", "Testgenerator", "Pop-Rock", 2001);
            byte[] original = File.ReadAllBytes(fixture);
            using var input = File.OpenRead(fixture);
            var bounds = Mp3Frames.AudioBounds(input); input.Dispose();
            byte[] prefix = original[..(int)bounds.Start], audio = original[(int)bounds.Start..(int)bounds.End];
            byte[] id1 = new byte[128]; "TAG"u8.CopyTo(id1);
            byte[] endTag = [.. "ID3"u8.ToArray(), 4, 0, 16, 0, 0, 0, 0, .. "3DI"u8.ToArray(), 4, 0, 16, 0, 0, 0, 0];
            foreach (bool doubleTags in new[] { false, true })
            foreach (bool trailingTag in new[] { false, true })
            {
                string folder = Path.Combine(root, "Doppelt-" + doubleTags + "-Endtag-" + trailingTag);
                Directory.CreateDirectory(folder);
                string path = Path.Combine(folder, "Taggrenzen - Testgenerator.mp3");
                byte[] wireBody = (doubleTags ? prefix : []).Concat(audio).Concat(trailingTag ? endTag : []).ToArray();
                File.WriteAllBytes(path, prefix.Concat(wireBody).Concat(id1).ToArray());
                string fileHash = Sha(path), expected = Convert.ToHexString(SHA256.HashData(wireBody)).ToLowerInvariant();
                var metadata = SharedAudioMetadata.Read(path, fileHash)!;
                Check(metadata.AudioHash == expected && SharedAudioMetadata.AudioIdentity(path, default) == expected
                    && Convert.FromBase64String(metadata.Prefix).SequenceEqual(prefix) && Convert.FromBase64String(metadata.Suffix).SequenceEqual(id1),
                    $"Bestehendes V1-Protokoll bleibt bei doppelten Tags={doubleTags} und ID3-Endtag={trailingTag} unverändert");
                string output = path + ".Tagprobe";
                metadata.Apply(path, output);
                Check(Sha(output) == fileHash && Sha(path) == fileHash,
                    "Gemeinsame Taghülle rekonstruiert die Datei bytegenau und erhält das Original");
                using var physical = File.OpenRead(path);
                var physicalBounds = Mp3Frames.AudioBounds(physical);
                Check(physicalBounds.End - physicalBounds.Start == audio.Length,
                    "Der separate Audioprüfvergleich erkennt weiterhin die tatsächlichen MPEG-Grenzen");
                if (doubleTags)
                {
                    var backend = new PreviewBackend();
                    using var publisher = backend.Repository("editor", Path.Combine(folder, "Senderprofil"));
                    var published = await publisher.SynchronizeMusicAsync(folder);
                    Check(published.Warnings.Count == 0 && published.Uploaded == 1 && !published.RetryNeeded,
                        "Datei mit mehreren ID3-Blöcken wird vom strengen V1-Musikdienst angenommen");
                    string receiverFolder = Path.Combine(root, "Empfang-" + trailingTag);
                    using var receiver = backend.Repository("future", Path.Combine(folder, "Empfangsprofil"));
                    var received = await receiver.SynchronizeMusicAsync(receiverFolder);
                    string copy = Directory.GetFiles(receiverFolder, "*.mp3").Single();
                    Check(received.Warnings.Count == 0 && Sha(copy) == fileHash && Sha(path) == fileHash,
                        "Gemeinsamer Abgleich erhält doppelte und nachgestellte Tags sowie die Audiospur bytegleich");
                }
            }
            foreach (var status in new[] { HttpStatusCode.BadRequest, HttpStatusCode.ServiceUnavailable })
            {
                string folder = Path.Combine(root, "Antwort-" + (int)status);
                string source = TestAudio(folder, "Abgelehnte Daten", "Testgenerator");
                string before = Sha(source);
                var backend = new PreviewBackend { SharedWriteFailureStatus = status,
                    SharedWriteFailureMessage = "Die Taghülle enthält Daten außerhalb der unterstützten MP3-Taggrenzen." };
                using var repository = backend.Repository("editor", Path.Combine(folder, "Profil"));
                var result = await repository.SynchronizeMusicAsync(folder);
                Check(result.Issues is { Count: 1 } && result.Issues[0].AutomaticRetry == (status != HttpStatusCode.BadRequest)
                    && result.RetryNeeded == (status != HttpStatusCode.BadRequest) && Sha(source) == before,
                    $"HTTP {(int)status}: lokale Bearbeitung geschützt und nur vorübergehende Fehler automatisch wiederholen");
                if (status == HttpStatusCode.BadRequest)
                    Check(result.Warnings.Single().Contains("MP3-Taggrenzen"), "Dauerhafte Ablehnung nennt den konkreten sicheren Tagfehler");
            }
        }
        finally { AppPaths.UseDataRoot(saved); }
    }
}
