using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Nodes;
using MischWerk.MusikSchnitt.Ramp;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    private sealed partial class PreviewBackend
    {
        internal HttpStatusCode? SharedWriteFailureStatus;
        internal string SharedWriteFailureMessage = "";
        readonly object sharedWriteGate = new();
        internal void SetMusicAccess(string uid, bool publish, bool metadata, bool audio, bool owner = false, bool enabled = true)
        {
            Put("accountPermissions/" + uid, new
            {
                version = new { integerValue = "1" }, revision = new { integerValue = "1" },
                enabled = new { booleanValue = enabled }, ownerProtected = new { booleanValue = owner },
                permissions = new { mapValue = new { fields = new
                {
                    musicPublish = new { booleanValue = publish }, musicMetadataEdit = new { booleanValue = metadata }, musicAudioEdit = new { booleanValue = audio }
                } } }
            });
        }
        HttpResponseMessage SharedMusicReply(string uid, string body)
        {
            static HttpResponseMessage Failure(HttpStatusCode status, string code) => Json(new { error = new { code } }, status);
            if (SharedWriteFailureStatus is { } failure)
                return Json(new { error = new { code = "invalid_music", message = SharedWriteFailureMessage } }, failure);
            if (!Documents.TryGetValue("accountPermissions/" + uid, out var permissions)) return Failure(HttpStatusCode.Forbidden, "permission_denied");
            using var inputDocument = JsonDocument.Parse(body);
            var input = inputDocument.RootElement;
            string id = input.GetProperty("documentId").GetString()!, path = "musikredaktion_catalog/" + id;
            string operation = input.GetProperty("operation").GetString()!;
            lock (sharedWriteGate)
            {
                bool objectReady = !input.TryGetProperty("entry", out var proposed) || Objects.ContainsKey(proposed.GetProperty("downloadObject").GetString()!);
                if (objectReady && BeforeCatalogWrite is { } callback) { BeforeCatalogWrite = null; callback(); }
                var access = SharedMusicAccess.Parse(Documents["accountPermissions/" + uid]);
                Documents.TryGetValue(path, out var current);
                bool exists = current.ValueKind == JsonValueKind.Object;
                string? expected = input.GetProperty("expectedUpdateTime").ValueKind == JsonValueKind.Null ? null : input.GetProperty("expectedUpdateTime").GetString();
                if (exists ? expected != current.GetProperty("updateTime").GetString() : expected is not null)
                    return Failure(HttpStatusCode.Conflict, "music_changed");
                var fields = exists ? JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(current.GetProperty("fields").GetRawText())! : [];
                if (fields.TryGetValue("removed", out var removed) && removed.GetProperty("booleanValue").GetBoolean())
                    return Failure(HttpStatusCode.Conflict, "music_removed");
                if (operation == "remove")
                {
                    if (!access.Remove) return Failure(HttpStatusCode.Forbidden, "permission_denied");
                    fields["removed"] = JsonSerializer.SerializeToElement(new { booleanValue = true });
                }
                else if (operation == "upsert")
                {
                    var entry = input.GetProperty("entry");
                    string[] expectedKeys = ["title", "artist", "storageLocation", "downloadObject", "downloadSha256", "downloadFileName", "downloadSize", "audioMetadata"];
                    if (!entry.EnumerateObject().Select(property => property.Name).ToHashSet().SetEquals(expectedKeys)) return Failure(HttpStatusCode.BadRequest, "invalid_music");
                    if (SharedAudioMetadata.Parse(entry.GetProperty("audioMetadata").GetString()!) is { } metadata)
                    {
                        byte[] prefix = Convert.FromBase64String(metadata.Prefix);
                        // Eigenständige Grenze des veröffentlichten Servers: genau ein führender ID3-Block.
                        if (prefix.Length > 0 && (prefix.Length < 10 || !prefix.AsSpan(0, 3).SequenceEqual("ID3"u8)
                            || prefix.Length != 10L + (prefix[6] << 21) + (prefix[7] << 14) + (prefix[8] << 7) + prefix[9]
                                + ((prefix[5] & 16) != 0 ? 10 : 0))) return Failure(HttpStatusCode.BadRequest, "invalid_music");
                    }
                    string OldString(string key) => fields.TryGetValue(key, out var value) && value.TryGetProperty("stringValue", out var text) ? text.GetString() ?? "" : "";
                    bool audioChanged = exists && (OldString("downloadObject") != entry.GetProperty("downloadObject").GetString() || OldString("downloadSha256") != entry.GetProperty("downloadSha256").GetString());
                    static string Tags(string value)
                    {
                        if (value.Length == 0) return "";
                        var node = JsonNode.Parse(value)!.AsObject();
                        foreach (string key in new[] { "AudioHash", "FileHash", "FileSize" }) node.Remove(key);
                        if (node["Processing"] is JsonObject processing)
                        {
                            foreach (string key in new[] { "Hash", "Seconds", "SampleRate", "Channels", "GainRevision" }) processing.Remove(key);
                            if (processing["Classification"] is JsonObject classification) classification.Remove("Hash");
                        }
                        return node.ToJsonString();
                    }
                    bool metadataChanged = exists && (new[] { "title", "artist", "storageLocation", "downloadFileName" }.Any(key => OldString(key) != entry.GetProperty(key).GetString())
                        || Tags(OldString("audioMetadata")) != Tags(entry.GetProperty("audioMetadata").GetString()!));
                    if (!exists && !access.Publish || exists && (audioChanged && !access.Audio || metadataChanged && !access.Metadata)) return Failure(HttpStatusCode.Forbidden, "permission_denied");
                    if (RejectSharedAudioConfirmation) return Failure(HttpStatusCode.Conflict, "audio_unavailable");
                    if (!Objects.TryGetValue(entry.GetProperty("downloadObject").GetString()!, out var objectBytes)
                        || objectBytes.LongLength != entry.GetProperty("downloadSize").GetInt64()) return Failure(HttpStatusCode.Conflict, "audio_unavailable");
                    bool retireTags = input.TryGetProperty("retireTags", out var retire) && retire.ValueKind == JsonValueKind.True;
                    var oldEntry = exists ? FirestoreMusicCodec.ParseCatalogEntry(current) : null;
                    if (oldEntry?.Tags is { } oldTags && !retireTags && (Tags(OldString("audioMetadata")) != Tags(entry.GetProperty("audioMetadata").GetString()!)
                        || oldTags.Values.Title is { } priorTitle && entry.GetProperty("title").GetString() != priorTitle
                        || oldTags.Values.Artist is { } priorArtist && entry.GetProperty("artist").GetString() != priorArtist))
                        return Failure(HttpStatusCode.Conflict, "tags_changed");
                    foreach (var property in entry.EnumerateObject())
                        fields[property.Name] = property.Value.ValueKind == JsonValueKind.Number
                            ? JsonSerializer.SerializeToElement(new { integerValue = property.Value.GetInt64().ToString(System.Globalization.CultureInfo.InvariantCulture) })
                            : JsonSerializer.SerializeToElement(new { stringValue = property.Value.GetString() });
                    fields["metadataAuthority"] = JsonSerializer.SerializeToElement(new { booleanValue = true });
                    fields["removed"] = JsonSerializer.SerializeToElement(new { booleanValue = false });
                    if (!fields.ContainsKey("addedAt")) fields["addedAt"] = JsonSerializer.SerializeToElement(new { timestampValue = DateTime.UtcNow.ToString("O") });
                    string nextAudioHash = SharedAudioMetadata.Parse(entry.GetProperty("audioMetadata").GetString()!)?.AudioHash ?? ObjectAudioHash(objectBytes);
                    if (retireTags) fields["tags"] = JsonSerializer.SerializeToElement(new { nullValue = (object?)null });
                    else if (oldEntry?.Tags is { } retained && audioChanged)
                        fields["tags"] = FirestoreValue(JsonSerializer.Deserialize<JsonElement>((retained with
                        { AudioSha256 = nextAudioHash, Revision = retained.Revision + (retained.AudioSha256 == nextAudioHash ? 0 : 1) }).Serialize()));
                    fields["audioIdentity"] = FirestoreValue(JsonSerializer.SerializeToElement(new
                    { algorithm = RampMetadataFormat.HashAlgorithm, sha256 = nextAudioHash, downloadSha256 = entry.GetProperty("downloadSha256").GetString() }));
                    if (input.TryGetProperty("audioState", out var audioState))
                        fields["audioState"] = FirestoreValue(JsonSerializer.SerializeToElement(new { audioHashAlgorithm = RampMetadataFormat.HashAlgorithm,
                            audioSha256 = audioState.GetProperty("audioSha256").GetString(), gainRevision = audioState.GetProperty("gainRevision").GetInt32(),
                            downloadSha256 = entry.GetProperty("downloadSha256").GetString() }));
                }
                else if (operation == "setTags")
                {
                    if (!access.Metadata) return Failure(HttpStatusCode.Forbidden, "permission_denied");
                    SharedMusicTags tags;
                    try { tags = SharedMusicTags.Parse(input.GetProperty("tags").GetRawText()); }
                    catch (System.IO.InvalidDataException) { return Failure(HttpStatusCode.BadRequest, "invalid_tags"); }
                    var old = FirestoreMusicCodec.ParseCatalogEntry(current)!;
                    string audioHash = old.AudioMetadata?.AudioHash ?? old.AudioIdentitySha256;
                    if (audioHash.Length == 0 && Objects.TryGetValue(old.DownloadObjectPath, out var bytes)) audioHash = ObjectAudioHash(bytes);
                    if (tags.AudioSha256 != audioHash) return Failure(HttpStatusCode.Conflict, "audio_changed");
                    if (tags.Revision != (old.Tags?.Revision ?? 0) + 1) return Failure(HttpStatusCode.Conflict, "tags_changed");
                    fields["tags"] = FirestoreValue(JsonSerializer.Deserialize<JsonElement>(tags.Serialize()));
                    if (tags.Values.Title is { } title) fields["title"] = JsonSerializer.SerializeToElement(new { stringValue = title });
                    if (tags.Values.Artist is { } artist) fields["artist"] = JsonSerializer.SerializeToElement(new { stringValue = artist });
                }
                else if (operation == "setRamp")
                {
                    if (!access.Metadata) return Failure(HttpStatusCode.Forbidden, "permission_denied");
                    RampMetadata ramp;
                    try { ramp = RampMetadataFormat.Parse(input.GetProperty("ramp").GetRawText()); }
                    catch (System.IO.InvalidDataException) { return Failure(HttpStatusCode.BadRequest, "invalid_ramp"); }
                    var entry = FirestoreMusicCodec.ParseCatalogEntry(current)!;
                    string audioHash = entry.AudioMetadata?.AudioHash ?? entry.AudioIdentitySha256;
                    if (audioHash.Length == 0 && Objects.TryGetValue(entry.DownloadObjectPath, out var bytes))
                    {
                        audioHash = ObjectAudioHash(bytes);
                    }
                    if (ramp.AudioSha256 != audioHash) return Failure(HttpStatusCode.Conflict, "audio_changed");
                    if (entry.Ramp is { Origin: "manual" } previous && previous.AudioSha256 == ramp.AudioSha256 && ramp.Origin == "automatic")
                        return Failure(HttpStatusCode.Conflict, "ramp_manual_protected");
                    if (ramp.Revision != (entry.Ramp?.Revision ?? 0) + 1) return Failure(HttpStatusCode.Conflict, "ramp_changed");
                    fields["ramp"] = FirestoreValue(input.GetProperty("ramp"));
                    fields["audioIdentity"] = FirestoreValue(JsonSerializer.SerializeToElement(new { algorithm = RampMetadataFormat.HashAlgorithm,
                        sha256 = audioHash, downloadSha256 = entry.DownloadSha256 }));
                }
                else return Failure(HttpStatusCode.BadRequest, "invalid_music");
                fields["updatedAt"] = JsonSerializer.SerializeToElement(new { timestampValue = DateTime.UtcNow.ToString("O") });
                Put(path, fields);
                return Json(new { saved = true, documentId = id });
            }
        }
        static string ObjectAudioHash(byte[] bytes)
        {
            string probe = System.IO.Path.Combine(_root, Guid.NewGuid().ToString("N") + ".mp3");
            try { System.IO.File.WriteAllBytes(probe, bytes); return SharedAudioMetadata.AudioIdentity(probe, CancellationToken.None)!; }
            finally { if (System.IO.File.Exists(probe)) System.IO.File.Delete(probe); }
        }
        static JsonElement FirestoreValue(JsonElement value) => value.ValueKind switch
        {
            JsonValueKind.Object => JsonSerializer.SerializeToElement(new { mapValue = new { fields = value.EnumerateObject().ToDictionary(property => property.Name, property => FirestoreValue(property.Value)) } }),
            JsonValueKind.Null => JsonSerializer.SerializeToElement(new { nullValue = (object?)null }),
            JsonValueKind.Number => JsonSerializer.SerializeToElement(new { integerValue = value.GetInt64().ToString(System.Globalization.CultureInfo.InvariantCulture) }),
            JsonValueKind.True or JsonValueKind.False => JsonSerializer.SerializeToElement(new { booleanValue = value.GetBoolean() }),
            JsonValueKind.Array => JsonSerializer.SerializeToElement(new { arrayValue = new { values = value.EnumerateArray().Select(FirestoreValue).ToArray() } }),
            _ => JsonSerializer.SerializeToElement(new { stringValue = value.GetString() })
        };
    }
}
