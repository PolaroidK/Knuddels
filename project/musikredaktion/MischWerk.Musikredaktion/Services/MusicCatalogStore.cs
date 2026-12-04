using System.Globalization;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.Sqlite;

using static MischWerk.Musikredaktion.Services.FirestoreMusicCodec;

namespace MischWerk.Musikredaktion.Services;

// Dauerhafter lokaler Spiegel des gemeinsamen Firestore-Katalogs musikredaktion_catalog.
// Firestore bleibt führend; dieser Speicher hält nur bestätigte Serverfassungen.
//
// Je Dokument liegen die vollständige Serverfassung und eine schlanke Fassung ohne
// MP3-Tag-Hülle. Anzeige und Laufkatalog lesen die schlanke Fassung; die Hülle wird
// nur für Titel geladen, die tatsächlich angepasst oder veröffentlicht werden.
//
// „Vollständig“ und der Änderungsstand werden ausschließlich nach einer erfolgreich
// gespeicherten vollständigen Abfrage beziehungsweise Änderungsabfrage gesetzt. Jede
// Änderung erfolgt in einer SQLite-Transaktion; ein Abbruch hinterlässt den vorherigen
// bestätigten Stand. Ein beschädigter Speicher wird verworfen und vollständig neu geladen.
internal sealed class MusicCatalogStore
{
    const int SchemaVersion = 1;
    internal const string EnvelopeOmittedField = "_lokalOhneHuelle";
    readonly string _path;
    readonly object _gate = new();
    bool _ready;

    internal MusicCatalogStore(string path) => _path = path;

    internal string Path => _path;

    /// <summary>Speicher für ein Firebase-Projekt und eine Datenbank im lokalen Datenordner.</summary>
    internal static MusicCatalogStore For(string directory, FirebaseOptions options)
    {
        string key = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes(options.ProjectId + "\n" + options.DatabaseId)))[..16].ToLowerInvariant();
        return new(System.IO.Path.Combine(directory, "musikkatalog-" + key + ".db"));
    }

    internal sealed record State(bool Complete, int Count, long MaxUpdatedAt, DateTimeOffset VerifiedAt, DateTimeOffset FullAt);

    SqliteConnection Open()
    {
        lock (_gate)
        {
            if (!_ready) { Prepare(); _ready = true; }
        }
        var connection = Connect();
        connection.Open();
        return connection;
    }

    SqliteConnection Connect() => new(new SqliteConnectionStringBuilder { DataSource = _path, Pooling = false, Mode = SqliteOpenMode.ReadWriteCreate }.ToString());

    void Prepare()
    {
        Directory.CreateDirectory(System.IO.Path.GetDirectoryName(_path)!);
        try { CreateSchema(); }
        catch (Exception ex) when (ex is SqliteException or InvalidDataException) { Discard(); CreateSchema(); }
    }

    void CreateSchema()
    {
        using var connection = Connect(); connection.Open();
        Execute(connection, "PRAGMA journal_mode=WAL;");
        if (Scalar(connection, "PRAGMA quick_check;") is not "ok") throw new InvalidDataException("Der lokale Musikkatalog ist beschädigt.");
        Execute(connection, """
            CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS documents (
                id TEXT PRIMARY KEY, update_time INTEGER NOT NULL, updated_at INTEGER NOT NULL,
                full_json TEXT NOT NULL, light_json TEXT NOT NULL);
            """);
        string? schema = Scalar(connection, "SELECT value FROM meta WHERE key = 'schema';");
        if (schema is null) Execute(connection, $"INSERT INTO meta(key, value) VALUES('schema', '{SchemaVersion}');");
        else if (schema != SchemaVersion.ToString(CultureInfo.InvariantCulture)) throw new InvalidDataException("Unbekannter Aufbau des lokalen Musikkatalogs.");
    }

    void Discard()
    {
        SqliteConnection.ClearAllPools();
        foreach (string suffix in new[] { "", "-wal", "-shm" })
            if (File.Exists(_path + suffix)) File.Delete(_path + suffix);
    }

    /// <summary>Verwirft einen unbrauchbaren Speicher; der nächste Lauf lädt vollständig neu.</summary>
    internal void Reset()
    {
        lock (_gate) { Discard(); _ready = false; }
    }

    internal State Read()
    {
        try
        {
            using var connection = Open();
            var meta = Meta(connection);
            int count = Convert.ToInt32(Scalar(connection, "SELECT COUNT(*) FROM documents;"), CultureInfo.InvariantCulture);
            return new(meta.GetValueOrDefault("complete") == "1", count, Long(meta, "max_updated_at"),
                new(Long(meta, "verified_at"), TimeSpan.Zero), new(Long(meta, "full_at"), TimeSpan.Zero));
        }
        catch (Exception ex) when (ex is SqliteException or InvalidDataException or FormatException) { Reset(); return new(false, 0, 0, DateTimeOffset.MinValue, DateTimeOffset.MinValue); }
    }

    /// <summary>Ersetzt den gesamten Bestand nach einer erfolgreichen vollständigen Abfrage.</summary>
    internal void ReplaceAll(IReadOnlyList<JsonElement> documents, DateTimeOffset now)
    {
        using var connection = Open();
        using var transaction = connection.BeginTransaction();
        Execute(connection, "DELETE FROM documents;", transaction);
        long max = 0;
        foreach (var document in documents) max = Math.Max(max, Insert(connection, transaction, document, replace: true));
        SetMeta(connection, transaction, ("complete", "1"), ("max_updated_at", max.ToString(CultureInfo.InvariantCulture)),
            ("verified_at", now.UtcTicks.ToString(CultureInfo.InvariantCulture)), ("full_at", now.UtcTicks.ToString(CultureInfo.InvariantCulture)));
        transaction.Commit();
    }

    /// <summary>Übernimmt eine erfolgreiche Änderungsabfrage und rückt erst danach den Änderungsstand vor.</summary>
    internal void ApplyChanges(IReadOnlyList<JsonElement> documents, DateTimeOffset now)
    {
        using var connection = Open();
        using var transaction = connection.BeginTransaction();
        var meta = Meta(connection, transaction);
        long max = Long(meta, "max_updated_at");
        foreach (var document in documents) max = Math.Max(max, Insert(connection, transaction, document, replace: false));
        SetMeta(connection, transaction, ("max_updated_at", max.ToString(CultureInfo.InvariantCulture)), ("verified_at", now.UtcTicks.ToString(CultureInfo.InvariantCulture)));
        transaction.Commit();
    }

    /// <summary>Eine einzeln bestätigte Fassung; der Änderungsstand bleibt unverändert.</summary>
    internal void Store(JsonElement document)
    {
        using var connection = Open();
        using var transaction = connection.BeginTransaction();
        Insert(connection, transaction, document, replace: false);
        transaction.Commit();
    }

    internal void Delete(string id)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM documents WHERE id = $id;";
        command.Parameters.AddWithValue("$id", id);
        command.ExecuteNonQuery();
    }

    /// <summary>Kennungen und Versionsstempel aller gespeicherten Fassungen.</summary>
    internal Dictionary<string, long> Versions()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT id, update_time FROM documents;";
        using var reader = command.ExecuteReader();
        var result = new Dictionary<string, long>(StringComparer.Ordinal);
        while (reader.Read()) result[reader.GetString(0)] = reader.GetInt64(1);
        return result;
    }

    /// <summary>Schlanke Fassungen ohne Tag-Hülle, Dokument für Dokument gelesen.</summary>
    internal IEnumerable<JsonElement> LightDocuments()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT light_json FROM documents;";
        using var reader = command.ExecuteReader();
        while (reader.Read())
        {
            using var parsed = JsonDocument.Parse(reader.GetString(0));
            yield return parsed.RootElement.Clone();
        }
    }

    /// <summary>Vollständige bestätigte Serverfassung einschließlich Tag-Hülle.</summary>
    internal JsonElement? FullDocument(string id)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT full_json FROM documents WHERE id = $id;";
        command.Parameters.AddWithValue("$id", id);
        if (command.ExecuteScalar() is not string json) return null;
        using var parsed = JsonDocument.Parse(json);
        return parsed.RootElement.Clone();
    }

    long Insert(SqliteConnection connection, SqliteTransaction transaction, JsonElement document, bool replace)
    {
        string id = ReadDocumentId(document);
        long version = document.TryGetProperty("updateTime", out var value) ? MusicCatalogVersions.Parse(value.GetString()) : 0;
        long updatedAt = UpdatedAt(document);
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        // Eine ältere Antwort überschreibt nie eine bereits gespeicherte neuere Fassung.
        command.CommandText = replace
            ? "INSERT INTO documents(id, update_time, updated_at, full_json, light_json) VALUES($id, $v, $u, $f, $l);"
            : """
              INSERT INTO documents(id, update_time, updated_at, full_json, light_json) VALUES($id, $v, $u, $f, $l)
              ON CONFLICT(id) DO UPDATE SET update_time = excluded.update_time, updated_at = excluded.updated_at,
                  full_json = excluded.full_json, light_json = excluded.light_json
              WHERE excluded.update_time >= documents.update_time;
              """;
        command.Parameters.AddWithValue("$id", id);
        command.Parameters.AddWithValue("$v", version);
        command.Parameters.AddWithValue("$u", updatedAt);
        command.Parameters.AddWithValue("$f", document.GetRawText());
        command.Parameters.AddWithValue("$l", Light(document));
        command.ExecuteNonQuery();
        return updatedAt;
    }

    internal static long UpdatedAt(JsonElement document) =>
        document.TryGetProperty("fields", out var fields) && fields.TryGetProperty("updatedAt", out var field)
            && field.TryGetProperty("timestampValue", out var stamp) ? MusicCatalogVersions.Parse(stamp.GetString()) : 0;

    /// <summary>Dieselbe Serverfassung ohne Base64-Tag-Hülle; alle Hashes und Bearbeitungsstände bleiben.</summary>
    internal static string Light(JsonElement document)
    {
        var node = JsonNode.Parse(document.GetRawText())!.AsObject();
        if (node["fields"] is JsonObject fields && fields["audioMetadata"]?["stringValue"]?.GetValue<string>() is { Length: > 0 } json)
        {
            try
            {
                if (SharedAudioMetadata.Parse(json) is { } metadata)
                {
                    fields["audioMetadata"] = new JsonObject { ["stringValue"] = JsonSerializer.Serialize(metadata with { Prefix = "", Suffix = "" }) };
                    fields[EnvelopeOmittedField] = new JsonObject { ["booleanValue"] = true };
                }
            }
            // Unlesbare Hüllen bleiben unverändert; der Katalogcodec behandelt sie wie bisher.
            catch (InvalidDataException) { }
        }
        return node.ToJsonString();
    }

    static Dictionary<string, string> Meta(SqliteConnection connection, SqliteTransaction? transaction = null)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "SELECT key, value FROM meta;";
        using var reader = command.ExecuteReader();
        var meta = new Dictionary<string, string>(StringComparer.Ordinal);
        while (reader.Read()) meta[reader.GetString(0)] = reader.GetString(1);
        return meta;
    }

    static void SetMeta(SqliteConnection connection, SqliteTransaction transaction, params (string Key, string Value)[] values)
    {
        foreach (var (key, value) in values)
        {
            using var command = connection.CreateCommand();
            command.Transaction = transaction;
            command.CommandText = "INSERT INTO meta(key, value) VALUES($k, $v) ON CONFLICT(key) DO UPDATE SET value = excluded.value;";
            command.Parameters.AddWithValue("$k", key); command.Parameters.AddWithValue("$v", value);
            command.ExecuteNonQuery();
        }
    }

    static long Long(Dictionary<string, string> meta, string key) =>
        meta.TryGetValue(key, out var text) && long.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out long value) ? value : 0;

    static void Execute(SqliteConnection connection, string sql, SqliteTransaction? transaction = null)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction; command.CommandText = sql; command.ExecuteNonQuery();
    }

    static string? Scalar(SqliteConnection connection, string sql)
    {
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteScalar() switch { null or DBNull => null, var value => Convert.ToString(value, CultureInfo.InvariantCulture) };
    }
}
