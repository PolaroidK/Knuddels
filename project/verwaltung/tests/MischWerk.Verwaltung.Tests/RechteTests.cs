using System.IO;
using MischWerk.Verwaltung.Core.Models;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 3 (rechte): Katalog, Kontenliste, einzelne Fachrechte, Revisionen, Kontoanlage und Inhaberschutz am echten Client.</summary>
[Trait(Kategorie.Name, Kategorie.Rechte)]
public sealed class RechteTests
{
    [Fact(DisplayName = "Katalog mit siebenundzwanzig getrennten Fachrechten und vollständige Kontenliste")]
    public async Task KatalogUndKontenliste()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        Assert.True((await client.LoadOwnPermissionsAsync()).Catalog.Count == 27, "Siebenundzwanzig getrennte Fachrechte erwartet.");
        var accounts = await client.LoadPermissionAccountsAsync();
        Assert.True(accounts.Count == 3 && accounts[0].IsOwner && accounts.Any(a => a.AccountDisabled), "Vollständige Kontenliste mit Inhaber und gesperrtem Konto erwartet.");
    }

    [Fact(DisplayName = "Speichern nutzt Rechte- und Namensrevision und koppelt keine Fachrechte")]
    public async Task EinzelneFachrechte()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var dj = (await client.LoadPermissionAccountsAsync()).Single(a => a.Uid == "dj-fixture");
        await client.SavePermissionsAsync(dj, true, "Studio Süd", FixtureBackend.Catalog.ToDictionary(x => x.Key, x => x.Key == "musicPublish"));
        Assert.True(backend.LastWrite!.Value.GetProperty("expectedRevision").GetInt64() == dj.Revision
            && backend.LastWrite.Value.GetProperty("expectedNameRevision").GetInt64() == dj.NameRevision, "Konfliktschutz für Rechte und Namen fehlt.");
        Assert.True(backend.Rights.Count(x => x.Value) == 1 && backend.Rights["musicPublish"], "Fachrechte wurden ungewollt gekoppelt.");
        foreach (var key in FixtureBackend.Catalog.Select(item => item.Key))
        {
            await client.SavePermissionsAsync(dj, true, "Studio Süd", FixtureBackend.Catalog.ToDictionary(item => item.Key, item => item.Key == key));
            Assert.True(backend.Rights.Count(item => item.Value) == 1 && backend.Rights[key], "Eine Einzelfreigabe verändert andere Fachrechte: " + key);
        }
    }

    [Fact(DisplayName = "Privater Kontoname wird mit Namensrevision gespeichert")]
    public async Task KontonameMitRevision()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var dj = (await client.LoadPermissionAccountsAsync()).Single(a => a.Uid == "dj-fixture");
        await client.SavePrivateAccountNameAsync(dj.Uid, "Süd", nameRevision: dj.NameRevision);
        Assert.True(backend.LastWrite!.Value.GetProperty("expectedNameRevision").GetInt64() == 2, "Namensrevision fehlt.");
    }

    [Fact(DisplayName = "Eine konkurrierende Rechteänderung wird abgelehnt")]
    public async Task KonkurrierendeAenderung()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var dj = (await client.LoadPermissionAccountsAsync()).Single(a => a.Uid == "dj-fixture");
        backend.DenyWrite = true;
        await Assert.ThrowsAnyAsync<InvalidOperationException>(() => client.SavePermissionsAsync(dj, true, "Alt", backend.Rights));
    }

    [Fact(DisplayName = "Der Änderungsverlauf ist vollständig")]
    public async Task Aenderungsverlauf()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var history = await client.LoadPermissionHistoryAsync("dj-fixture");
        Assert.True(history.Count == 1 && history[0].Changes.Single() is { Label: "Musikbestand nutzen", Granted: true } && !history[0].NameChanged
            && history[0].ChangedAt == DateTimeOffset.FromUnixTimeMilliseconds(1794564000000L), "Änderungsverlauf ist unvollständig.");
    }

    [Fact(DisplayName = "Neues Konto wird bestätigt angelegt und die Passwort-E-Mail deutsch angefordert")]
    public async Task KontoAnlegen()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var created = await client.CreateFirebaseAccountAsync("neu@example.invalid");
        Assert.True(created.Uid == "new-fixture", "Neues Konto wurde nicht bestätigt.");
        await client.RequestPasswordResetEmailAsync(created.Email);
        Assert.True(backend.LastLocale == "de", "Passwort-E-Mail ist nicht deutsch angefordert.");
    }

    [Fact(DisplayName = "Entzogene Inhaberschaft wird innerhalb der Sitzung nicht weiterverwendet")]
    public async Task EntzogeneInhaberschaft()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var dj = (await client.LoadPermissionAccountsAsync()).Single(a => a.Uid == "dj-fixture");
        var access = await client.LoadDjServerAccessAsync(dj.Uid);
        var before = backend.Writes;
        backend.Owner = false;
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.SavePermissionsAsync(dj, true, "Süd", backend.Rights));
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.SaveDjServerAccessAsync(dj.Uid, access!));
        Assert.True(backend.Writes == before, "Entzogene Inhaberschaft wurde innerhalb der Sitzung weiterverwendet.");
    }

    [Fact(DisplayName = "Ein Fremdkonto erreicht keine Verwaltungsdaten")]
    public async Task FremdkontoAbgewiesen()
    {
        using var backend = new FixtureBackend { Owner = false }; using var client = backend.Client();
        Assert.False((await client.LoadOwnPermissionsAsync()).CanManagePermissions, "Fremdkonto erhielt Inhaberschaft.");
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.LoadPermissionAccountsAsync());
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.CreateFirebaseAccountAsync("x@example.invalid"));
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.LoadDjServerAccessAsync("dj-fixture"));
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.SaveDjKnuddelsNickAsync("dj-fixture", "Nick"));
        Assert.True(backend.Writes == 0 && backend.PermissionLists == 0, "Fremdkonto hat Verwaltungsdaten erreicht.");
    }

    public static TheoryData<string> UngueltigeAntworten => ["wiederholte Seite", "fehlerhafte Antwort", "fremder Katalog", "früherer Musikkatalog"];

    [Theory(DisplayName = "Ungültige Serverantworten werden abgelehnt")]
    [MemberData(nameof(UngueltigeAntworten))]
    public async Task UngueltigeAntwort(string fall)
    {
        using var backend = fall switch
        {
            "wiederholte Seite" => new FixtureBackend { RepeatedPage = true },
            "fehlerhafte Antwort" => new FixtureBackend { Malformed = true },
            "fremder Katalog" => new FixtureBackend { WrongCatalog = true },
            _ => new FixtureBackend { LegacyCatalog = true },
        };
        using var client = backend.Client();
        if (fall == "wiederholte Seite") await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.LoadPermissionAccountsAsync());
        else await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.LoadOwnPermissionsAsync());
    }

    [Fact(DisplayName = "Eine unvollständige Kontoantwort wird abgelehnt und verändert keine Rechte")]
    public async Task UnvollstaendigeKontoantwort()
    {
        using var backend = new FixtureBackend { IncompletePermissions = true }; using var client = backend.Client();
        await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.LoadPermissionAccountsAsync());
        Assert.True(backend.Writes == 0, "Eine unvollständige Kontoantwort hat Rechte verändert.");
    }
}
