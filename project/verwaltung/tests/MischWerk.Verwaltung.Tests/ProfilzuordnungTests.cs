using System.IO;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 3 (profilzuordnung): Zuordnung zwischen Konto und Teamprofil mit Revisionsschutz und vollständiger Bestätigung.</summary>
[Trait(Kategorie.Name, Kategorie.Profilzuordnung)]
public sealed class ProfilzuordnungTests
{
    [Fact(DisplayName = "Profilzuordnung wird vollständig geladen und mit Revisionsschutz gespeichert")]
    public async Task LadenUndSpeichern()
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var binding = await client.LoadEditorialBindingAsync("dj-fixture");
        Assert.True(binding.ProfileId == "profile-one" && binding.Nick == "StudioSued" && binding.Revision == 1, "Profilzuordnung ist unvollständig.");
        await client.SaveEditorialBindingAsync("dj-fixture", binding.ProfileId, binding.Revision);
        Assert.True(backend.LastWrite!.Value.GetProperty("expectedRevision").GetInt64() == 1, "Revisionsschutz der Profilzuordnung fehlt.");
    }

    [Theory(DisplayName = "Eine unvollständige oder veraltete Speicherbestätigung wird verständlich abgelehnt")]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task UnbestaetigteSpeicherung(bool incomplete, bool stale)
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var binding = await client.LoadEditorialBindingAsync("dj-fixture");
        backend.IncompleteBinding = incomplete; backend.StaleBindingSave = stale;
        var error = await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.SaveEditorialBindingAsync("dj-fixture", binding.ProfileId, binding.Revision));
        Assert.True(error.Message.Contains("Profilzuordnung nicht vollständig bestätigt", StringComparison.Ordinal), "Die fehlende Bestätigung der Profilzuordnung ist nicht verständlich gemeldet.");
    }

    [Fact(DisplayName = "Eine unvollständige Profilzuordnung wird nicht geladen")]
    public async Task UnvollstaendigesLaden()
    {
        using var backend = new FixtureBackend { IncompleteBinding = true }; using var client = backend.Client();
        var error = await Assert.ThrowsAnyAsync<InvalidDataException>(() => client.LoadEditorialBindingAsync("dj-fixture"));
        Assert.True(error.Message.Contains("Profilzuordnung konnte nicht vollständig geladen", StringComparison.Ordinal), "Eine unvollständige Profilzuordnung ist nicht verständlich gemeldet.");
    }
}
