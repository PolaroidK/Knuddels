using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Tests;

// Ausschließlich synthetische Daten. Kein Netzwerktransport und keine Produktionssitzung.
sealed class FixtureBackend : HttpMessageHandler
{
    internal static readonly FirebaseOptions Options = new("synthetic-key", "radio-mischwerk", "(default)");
    internal static FirebaseSession Session => new("owner-fixture", "synthetic-token", "synthetic-refresh", DateTimeOffset.UtcNow.AddHours(1), "inhaber@example.invalid");
    internal static readonly PermissionDefinition[] Catalog = [
        new("scheduleEdit", "Sendeplan verwalten", "Sendungen im Sendeplan bearbeiten."),
        new("scheduleOwnEdit", "Eigene Sendungen bearbeiten", "Nur eigene Sendungen bearbeiten."),
        new("scheduleDraft", "Sendeplanentwürfe einreichen", "Sendeplanänderungen zur Freigabe einreichen."),
        new("scheduleOwnDraft", "Eigene Sendungsentwürfe", "Eigene Sendungen zur Freigabe einreichen."),
        new("pageStartEdit", "Startseite bearbeiten", "Texte der Startseite bearbeiten."),
        new("pageTeamEdit", "Teamseite bearbeiten", "Texte der Teamseite bearbeiten."),
        new("pageWishEdit", "Wunschboxseite bearbeiten", "Texte der Wunschboxseite bearbeiten."),
        new("pageScheduleEdit", "Sendeplanseite bearbeiten", "Texte der Sendeplanseite bearbeiten."),
        new("pageHistoryEdit", "Historienseite bearbeiten", "Texte der Historienseite bearbeiten."),
        new("pageChartsEdit", "Chartseite bearbeiten", "Texte der Chartstürmerseite bearbeiten."),
        new("pageStartDraft", "Entwürfe für Startseite", "Startseitentexte zur Freigabe einreichen."),
        new("pageTeamDraft", "Entwürfe für Teamseite", "Teamseitentexte zur Freigabe einreichen."),
        new("pageWishDraft", "Entwürfe für Wunschboxseite", "Wunschboxtexte zur Freigabe einreichen."),
        new("pageScheduleDraft", "Entwürfe für Sendeplanseite", "Sendeplanseitentexte zur Freigabe einreichen."),
        new("pageHistoryDraft", "Entwürfe für Historienseite", "Historientexte zur Freigabe einreichen."),
        new("pageChartsDraft", "Entwürfe für Chartseite", "Chartseitentexte zur Freigabe einreichen."),
        new("designManage", "Design auswählen", "Die gemeinsame Gestaltung ändern."),
        new("teamProfilesEdit", "Teamprofile pflegen", "Öffentliche Teamprofile und Fotos bearbeiten. Vergibt keine Moderationszulassung."),
        new("teamOwnEdit", "Eigenes Teamprofil bearbeiten", "Nur das eigene Teamprofil bearbeiten."),
        new("teamDraft", "Teamprofilentwürfe einreichen", "Teamprofile zur Freigabe einreichen."),
        new("teamOwnDraft", "Eigenes Profil zur Freigabe", "Eigenes Profil zur Freigabe einreichen."),
        new("chartsView", "Chartauswertung ansehen", "Monatliche Auswertungen ansehen und exportieren."),
        new("chartsManage", "Chartstürmer freigeben", "Den öffentlichen Chartstürmer-Reiter ein- oder ausblenden."),
        new("musicPublish", "Neue Musik bereitstellen", "Neue lokale Titel automatisch für alle bereitstellen. Ohne Freigabe bleiben neue Titel ausschließlich lokal."),
        new("musicMetadataEdit", "Gemeinsame Musikdaten und Ramp pflegen", "Titel-, Tag- und Ramp-Änderungen automatisch für alle übernehmen. Ohne Freigabe wirken Änderungen ausschließlich lokal."),
        new("musicAudioEdit", "Gemeinsame Audiofassungen ersetzen", "Geänderte Audiospuren, etwa nach einem Schnitt, automatisch für alle übernehmen. Ohne Freigabe bleiben sie ausschließlich lokal."),
        new("djBroadcast", "Live Studio nutzen", "Sendungen starten und persönliche Übergaben nutzen. Wunschaktionen benötigen zusätzlich die aktuelle Knuddels-Moderation.") ];
    internal bool Owner = true, DenyWrite, Malformed, ExpiredOnce, RepeatedPage, WrongRefreshUid, IncompleteDjSave, WrongCatalog, LegacyCatalog, IncompletePermissions, IncompleteBinding, StaleBindingSave;
    internal int Writes, Refreshes, PermissionLists;
    internal int HistoryReads, AccessReads, NickReads, Requests;
    internal TaskCompletionSource? HistoryGate;
    internal long Revision = 4;
    internal Dictionary<string, bool> Rights = Catalog.ToDictionary(item => item.Key, item => item.Key is "musicPublish" or "djBroadcast");
    internal JsonElement? LastWrite;
    internal string? LastLocale;
    internal AdministrationClient Client(FirebaseSession? session = null) => new(Options, session ?? Session, this);
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        Interlocked.Increment(ref Requests);
        ct.ThrowIfCancellationRequested();
        var uri = request.RequestUri!;
        var input = request.Content is null ? "{}" : await request.Content.ReadAsStringAsync(ct);
        if (uri.Host == "securetoken.googleapis.com")
        {
            Refreshes++;
            return Reply(new { user_id = WrongRefreshUid ? "intruder" : "owner-fixture", id_token = "renewed-fixture", refresh_token = "renewed-refresh", expires_in = "3600" });
        }
        if (uri.Host == "identitytoolkit.googleapis.com")
        {
            LastLocale = request.Headers.TryGetValues("X-Firebase-Locale", out var values) ? values.Single() : null;
            if (uri.AbsolutePath.EndsWith("signInWithPassword")) return Reply(new { localId = "owner-fixture", idToken = "synthetic-token", refreshToken = "synthetic-refresh", expiresIn = "3600", email = "inhaber@example.invalid" });
            return Reply(new { email = "neues-konto@example.invalid" });
        }
        if (request.Headers.Authorization?.Scheme != "Bearer") throw new Exception("Sitzungstoken fehlt.");
        if (ExpiredOnce) { ExpiredOnce = false; return Reply(new { error = "expired" }, HttpStatusCode.Unauthorized); }
        using var document = JsonDocument.Parse(input);
        var row = document.RootElement;
        if (uri.AbsolutePath.EndsWith("manageAccountPermissions"))
        {
            var operation = row.GetProperty("operation").GetString();
            // Wie das führende Backend für aktuelle Clients: Katalog, Kontenliste und Speicherung nur mit Rechteschema 3.
            if (operation is "self" or "list" or "save" && (!row.TryGetProperty("schemaVersion", out var schema) || schema.ValueKind != JsonValueKind.Number || schema.GetInt32() != 3))
                throw new Exception("Anfrage ohne Rechteschema 3: " + operation);
            if (Malformed) return new(HttpStatusCode.OK) { Content = new StringContent("<broken>") };
            if (operation == "self")
            {
                var catalog = LegacyCatalog ? Catalog.Where(item => !item.Key.StartsWith("music", StringComparison.Ordinal))
                    .Append(new PermissionDefinition("musicUse", "Musikbestand nutzen", "Frühere Freigabe")) : Catalog;
                return Reply(new { canManagePermissions = Owner, catalog = catalog.Select(x => new { key = WrongCatalog ? "libraryAuthority" : x.Key, label = x.Label, description = x.Description }) });
            }
            if (!Owner) return Reply(new { error = new { code = "permission_denied" } }, HttpStatusCode.Forbidden);
            if (operation == "getEditorialBinding")
                return IncompleteBinding ? Reply(new { profileId = "profile-one", revision = 1, profiles = new[] { new { id = "profile-one", nick = "Studio Süd" } } })
                    : Reply(new { profileId = "profile-one", revision = 1, nick = "StudioSued", profiles = new[] { new { id = "profile-one", nick = "Studio Süd" } } });
            if (operation == "setEditorialBinding")
            {
                Writes++; LastWrite = row.Clone();
                var expected = row.GetProperty("expectedRevision").GetInt64();
                if (IncompleteBinding) return Reply(new { saved = true });
                return Reply(new { saved = true, revision = StaleBindingSave ? expected : expected + 1 });
            }
            if (operation == "list")
            {
                PermissionLists++;
                var accounts = new[] { Account("owner-fixture", "inhaber@example.invalid", "Inhaberkonto", true, false), Account("dj-fixture", "dj@example.invalid", "Studio Süd", false, false), Account("paused-fixture", "gesperrt@example.invalid", "Gesperrtes Konto", false, true) };
                return Reply(new { accounts, nextPageToken = RepeatedPage ? "same-page" : null });
            }
            if (operation == "history")
            {
                Interlocked.Increment(ref HistoryReads);
                if (HistoryGate is not null) await HistoryGate.Task.WaitAsync(ct);
                return Reply(new { entries = new[] { new { changedAt = 1794564000000L, enabledBefore = true, enabledAfter = true, nameBefore = "", nameAfter = "", changes = new[] { new { label = "Musikbestand nutzen", granted = true } } } } });
            }
            if (operation is "save" or "setName")
            {
                Writes++; LastWrite = row.Clone();
                if (DenyWrite) return Reply(new { error = new { code = "permissions_changed" } }, HttpStatusCode.Conflict);
                if (operation == "save") { Rights = row.GetProperty("permissions").EnumerateObject().ToDictionary(x => x.Name, x => x.Value.GetBoolean()); return Reply(new { saved = true, revision = ++Revision }); }
                return Reply(new { saved = true, nameRevision = 3 });
            }
        }
        if (uri.AbsolutePath.EndsWith("createMusikredaktionAccount")) { Writes++; return Reply(new { uid = "new-fixture", role = "", needsPermissionAssignment = true }); }
        if (uri.AbsolutePath.EndsWith("studioWishAction")) { Writes++; LastWrite = row.Clone(); return Reply(new { saved = true, knuddelsNick = row.GetProperty("knuddelsNick").GetString() }); }
        if (uri.Host == "firestore.googleapis.com")
        {
            if (uri.AbsolutePath.Contains("djKnuddelsLinks")) { Interlocked.Increment(ref NickReads); return Reply(new { fields = new { nick = new { stringValue = "StudioSued" } } }); }
            if (request.Method == HttpMethod.Get) Interlocked.Increment(ref AccessReads);
            var fields = new { host = new { stringValue = "stream.example.invalid" }, port = new { integerValue = "8443" }, mountpoint = new { stringValue = "/dj07" }, moderatorId = new { stringValue = "7" }, username = new { stringValue = "studio" }, password = new { stringValue = "synthetisches-passwort" }, tls = new { booleanValue = true }, isPublic = new { booleanValue = false } };
            if (request.Method == HttpMethod.Patch) { Writes++; LastWrite = row.Clone(); if (IncompleteDjSave) return Reply(new { saved = true }); return Reply(new { name = "projects/radio-mischwerk/databases/(default)/documents/users/dj-fixture/profiles/account/djAccess/server", fields = row.GetProperty("fields"), updateTime = "2026-11-13T12:00:00Z" }); }
            return Reply(new { fields });
        }
        throw new Exception("Unerwartete Testanfrage: " + uri.AbsolutePath);
    }
    object Account(string uid, string email, string name, bool owner, bool disabled) => new { uid, email, displayName = name, isOwner = owner, accountDisabled = disabled, enabled = true, revision = Revision, nameRevision = 2,
        permissions = IncompletePermissions ? Rights.Where(pair => pair.Key != "musicMetadataEdit").ToDictionary(pair => pair.Key, pair => pair.Value)
            : owner ? Catalog.ToDictionary(item => item.Key, _ => true) : Rights };
    static HttpResponseMessage Reply(object data, HttpStatusCode status = HttpStatusCode.OK) => new(status) { Content = new StringContent(JsonSerializer.Serialize(data), Encoding.UTF8, "application/json") };
}
