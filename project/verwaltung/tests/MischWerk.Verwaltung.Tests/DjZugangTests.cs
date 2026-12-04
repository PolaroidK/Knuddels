using System.IO;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 3 (dj-zugaenge): DJ-Serverzugang und Knuddels-Nick der Wunschregie.</summary>
[Trait(Kategorie.Name, Kategorie.DjZugaenge)]
public sealed class DjZugangTests
{
    [Fact(DisplayName = "DJ-Zugang wird unverändert geladen und gespeichert")]
    public async Task ZugangUnveraendert()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var access = await client.LoadDjServerAccessAsync("dj-fixture");
        Assert.True(access is { Port: 8443, Password: "synthetisches-passwort", Mountpoint: "/dj07" }, "DJ-Zugang wurde verändert.");
        await client.SaveDjServerAccessAsync("dj-fixture", access!);
        Assert.True(backend.LastWrite!.Value.GetProperty("fields").GetProperty("password").GetProperty("stringValue").GetString() == access!.Password, "DJ-Passwort verändert.");
    }

    [Fact(DisplayName = "Ungültige DJ-Eingaben und Kontokennungen werden ohne Schreibvorgang abgelehnt")]
    public async Task UngueltigeEingaben()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var access = await client.LoadDjServerAccessAsync("dj-fixture");
        var before = backend.Writes;
        await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.SaveDjServerAccessAsync("dj-fixture", access! with { Mountpoint = "/fremd" }));
        await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.LoadDjServerAccessAsync("../other"));
        Assert.True(backend.Writes == before, "Ungültiger DJ-Zugang wurde geschrieben.");
    }

    [Fact(DisplayName = "Eine Speicherung ohne vollständige Serverbestätigung gilt nicht als gespeichert")]
    public async Task UnbestaetigteSpeicherung()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var access = await client.LoadDjServerAccessAsync("dj-fixture");
        backend.IncompleteDjSave = true;
        await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.SaveDjServerAccessAsync("dj-fixture", access!));
    }

    [Fact(DisplayName = "Knuddels-Nick wird gelesen, normalisiert, aufgehoben und ungültig abgelehnt")]
    public async Task KnuddelsNick()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        Assert.True(await client.LoadDjKnuddelsNickAsync("dj-fixture") == "StudioSued", "Nickabruf fehlerhaft.");
        Assert.True(await client.SaveDjKnuddelsNickAsync("dj-fixture", "  StudioSüd  ") == "StudioSüd", "Nicknormalisierung fehlerhaft.");
        Assert.True(await client.SaveDjKnuddelsNickAsync("dj-fixture", "") == "", "Nick ließ sich nicht aufheben.");
        await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.SaveDjKnuddelsNickAsync("dj-fixture", "Bad\nNick"));
    }
}
