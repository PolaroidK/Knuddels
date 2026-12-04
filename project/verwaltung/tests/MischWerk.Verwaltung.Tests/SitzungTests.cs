using System.IO;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 3 (sitzung): Lesestände der Sitzung, gebündelte Abrufe, Vorladen, Gültigkeitsdauer und Abbruch.</summary>
[Trait(Kategorie.Name, Kategorie.Sitzung)]
public sealed class SitzungTests
{
    sealed class SessionClock : TimeProvider
    {
        long _timestamp;
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;
        public override long GetTimestamp() => Interlocked.Read(ref _timestamp);
        public void Advance(TimeSpan duration) => Interlocked.Add(ref _timestamp, duration.Ticks);
    }

    [Fact(DisplayName = "Anmeldestand, Vorladen und gemeinsame Abrufe vermeiden doppelte Anfragen")]
    public async Task VorladenUndGemeinsameAbrufe()
    {
        using var backend = new FixtureBackend { HistoryGate = new(TaskCreationOptions.RunContinuationsAsynchronously) };
        using var session = await AdministrationSession.OpenAsync(backend.Client());
        var requests = backend.Requests;
        await session.LoadOwnPermissionsAsync();
        var accounts = await session.LoadPermissionAccountsAsync();
        Assert.True(backend.Requests == requests && backend.PermissionLists == 1, "Der Anmeldestand wurde für die erste Ansicht erneut angefordert.");
        var preload = session.PreloadAsync();
        Assert.True(!preload.IsCompleted && backend.AccessReads == 1 && backend.NickReads == 1, "Ein ausstehender Verlauf blockiert das Vorladen des DJ-Zugangs.");
        using var cancelledCaller = new CancellationTokenSource();
        var cancelled = session.LoadPermissionHistoryAsync("dj-fixture", cancelledCaller.Token);
        var shared = session.LoadPermissionHistoryAsync("dj-fixture");
        Assert.True(backend.HistoryReads == 1, "Parallele Ansichten laden denselben Verlauf mehrfach.");
        cancelledCaller.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => cancelled);
        backend.HistoryGate.SetResult();
        await preload.WaitAsync(TimeSpan.FromSeconds(2));
        Assert.True((await shared).Single().Changes.Single().Granted, "Der Abbruch einer Ansicht beendet den gemeinsamen Abruf.");
        requests = backend.Requests;
        await session.LoadDjServerAccessAsync("owner-fixture");
        await session.LoadDjKnuddelsNickAsync("owner-fixture");
        await session.LoadPermissionHistoryAsync("dj-fixture");
        Assert.True(backend.Requests == requests, "Vorgeladene Daten lösen beim Öffnen neue HTTP-Anfragen aus.");
        await session.LoadDjServerAccessAsync("dj-fixture");
        Assert.True(backend.AccessReads == 2, "Verschiedene DJ-Konten verwenden denselben Zugangscache.");
        var dj = accounts.Single(a => a.Uid == "dj-fixture");
        backend.Owner = false;
        await Assert.ThrowsAnyAsync<UnauthorizedAccessException>(() => session.SavePermissionsAsync(dj, true, dj.DisplayName, dj.Permissions));
        Assert.True(backend.Writes == 0, "Ein vorgeladener Inhaberstand erlaubt Änderungen nach Rechteentzug.");
    }

    [Fact(DisplayName = "Lesestände laufen ab und werden durch Neuladen und Schreibvorgänge verworfen")]
    public async Task GueltigkeitUndVerwerfen()
    {
        using var backend = new FixtureBackend();
        var clock = new SessionClock();
        using var session = new AdministrationSession(backend.Client(), clock);
        var accounts = await session.LoadPermissionAccountsAsync();
        await session.LoadPermissionAccountsAsync();
        Assert.True(backend.PermissionLists == 1, "Die warme Kontenliste wird erneut geladen.");
        clock.Advance(TimeSpan.FromSeconds(61));
        await session.LoadPermissionAccountsAsync();
        Assert.True(backend.PermissionLists == 2, "Ein abgelaufener Kontenstand wird weiterverwendet.");
        session.InvalidateReads();
        await session.LoadPermissionAccountsAsync();
        Assert.True(backend.PermissionLists == 3, "Neu laden verwendet einen alten Kontenstand.");
        var dj = accounts.Single(a => a.Uid == "dj-fixture");
        await session.SavePermissionsAsync(dj, true, dj.DisplayName, dj.Permissions);
        var updated = await session.LoadPermissionAccountsAsync();
        Assert.True(backend.PermissionLists == 4 && updated.Single(a => a.Uid == dj.Uid).Revision > dj.Revision, "Nach dem Speichern wird eine alte Rechteversion angezeigt.");
        backend.DenyWrite = true;
        await Assert.ThrowsAnyAsync<InvalidOperationException>(() => session.SavePermissionsAsync(dj, true, dj.DisplayName, dj.Permissions));
        await session.LoadPermissionAccountsAsync();
        Assert.True(backend.PermissionLists == 5, "Ein fehlgeschlagener Schreibvorgang lässt alte Lesestände bestehen.");
        await session.LoadDjServerAccessAsync(dj.Uid);
        clock.Advance(TimeSpan.FromSeconds(31));
        await session.LoadDjServerAccessAsync(dj.Uid);
        Assert.True(backend.AccessReads == 2, "Ein abgelaufener DJ-Zugang bleibt im Lesecache gültig.");
    }

    [Fact(DisplayName = "Ein fehlgeschlagener Abruf bleibt nicht im Zwischenspeicher")]
    public async Task FehlerNichtZwischengespeichert()
    {
        using var backend = new FixtureBackend { Malformed = true };
        using var session = new AdministrationSession(backend.Client());
        await Assert.ThrowsAnyAsync<InvalidDataException>(() => session.LoadOwnPermissionsAsync());
        backend.Malformed = false;
        Assert.True((await session.LoadOwnPermissionsAsync()).CanManagePermissions, "Ein fehlgeschlagener Abruf bleibt dauerhaft im Cache.");
    }

    [Fact(DisplayName = "Abmelden bricht laufende Abrufe ab und beendet die Sitzung")]
    public async Task AbmeldenBrichtAb()
    {
        using var backend = new FixtureBackend { HistoryGate = new(TaskCreationOptions.RunContinuationsAsynchronously) };
        var session = await AdministrationSession.OpenAsync(backend.Client());
        var pending = session.LoadPermissionHistoryAsync("dj-fixture");
        session.Dispose();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => pending);
        await Assert.ThrowsAnyAsync<ObjectDisposedException>(() => session.LoadPermissionAccountsAsync());
    }
}
