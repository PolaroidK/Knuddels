using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 3 (anmeldung): Passwortanmeldung und Sitzungserneuerung am echten Transport mit simuliertem Backend.</summary>
[Trait(Kategorie.Name, Kategorie.Anmeldung)]
public sealed class AnmeldungTests
{
    [Fact(DisplayName = "Die Passwortanmeldung liefert die Sitzung des Inhaberkontos")]
    public async Task Anmeldung()
    {
        using var backend = new FixtureBackend();
        using var identity = new FirebaseIdentityClient(FixtureBackend.Options, backend);
        var session = await identity.SignInAsync("inhaber@example.invalid", "nur-fixture");
        Assert.True(session.UserId == "owner-fixture", "Anmeldung konnte nicht verarbeitet werden.");
    }

    [Fact(DisplayName = "Eine abgelaufene Sitzung wird nach 401 erneuert und die Anfrage wiederholt")]
    public async Task ErneuerungNach401()
    {
        using var backend = new FixtureBackend { ExpiredOnce = true }; using var client = backend.Client();
        Assert.True((await client.LoadOwnPermissionsAsync()).CanManagePermissions && backend.Refreshes == 1, "401 wurde nicht mit erneuerter Sitzung wiederholt.");
    }

    [Fact(DisplayName = "Eine erneuerte Sitzung eines fremden Kontos wird nicht verwendet")]
    public async Task FremdeErneuerung()
    {
        using var backend = new FixtureBackend { WrongRefreshUid = true };
        using var client = backend.Client(FixtureBackend.Session with { ExpiresAt = DateTimeOffset.MinValue });
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => client.LoadOwnPermissionsAsync());
        Assert.True(backend.PermissionLists == 0, "Fremde erneuerte Sitzung wurde genutzt.");
    }
}
