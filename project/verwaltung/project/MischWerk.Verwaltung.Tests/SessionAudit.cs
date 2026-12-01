using System.Windows.Controls;
using MischWerk.Verwaltung.Core.Services;
using MischWerk.Verwaltung.Views;

namespace MischWerk.Verwaltung.Tests;

static partial class Program
{
    sealed class SessionClock : TimeProvider
    {
        long _timestamp;
        public override long TimestampFrequency => TimeSpan.TicksPerSecond;
        public override long GetTimestamp() => Interlocked.Read(ref _timestamp);
        public void Advance(TimeSpan duration) => Interlocked.Add(ref _timestamp, duration.Ticks);
    }

    static async Task CheckSessionAsync()
    {
        using (var backend = new FixtureBackend { HistoryGate = new(TaskCreationOptions.RunContinuationsAsynchronously) })
        using (var session = await AdministrationSession.OpenAsync(backend.Client()))
        {
            var requests = backend.Requests;
            await session.LoadOwnPermissionsAsync();
            var accounts = await session.LoadPermissionAccountsAsync();
            Check(backend.Requests == requests && backend.PermissionLists == 1, "Der Anmeldestand wurde für die erste Ansicht erneut angefordert.");
            var preload = session.PreloadAsync();
            Check(!preload.IsCompleted && backend.AccessReads == 1 && backend.NickReads == 1, "Ein ausstehender Verlauf blockiert das Vorladen des DJ-Zugangs.");
            using var cancelledCaller = new CancellationTokenSource();
            var cancelled = session.LoadPermissionHistoryAsync("dj-fixture", cancelledCaller.Token);
            var shared = session.LoadPermissionHistoryAsync("dj-fixture");
            Check(backend.HistoryReads == 1, "Parallele Ansichten laden denselben Verlauf mehrfach.");
            cancelledCaller.Cancel();
            await Reject<OperationCanceledException>(() => cancelled);
            backend.HistoryGate.SetResult();
            await preload.WaitAsync(TimeSpan.FromSeconds(2));
            Check((await shared).Single().Changes.Single().Granted, "Der Abbruch einer Ansicht beendet den gemeinsamen Abruf.");
            requests = backend.Requests;
            await session.LoadDjServerAccessAsync("owner-fixture");
            await session.LoadDjKnuddelsNickAsync("owner-fixture");
            await session.LoadPermissionHistoryAsync("dj-fixture");
            Check(backend.Requests == requests, "Vorgeladene Daten lösen beim Öffnen neue HTTP-Anfragen aus.");
            await session.LoadDjServerAccessAsync("dj-fixture");
            Check(backend.AccessReads == 2, "Verschiedene DJ-Konten verwenden denselben Zugangscache.");
            var dj = accounts.Single(a => a.Uid == "dj-fixture");
            backend.Owner = false;
            await Reject<UnauthorizedAccessException>(() => session.SavePermissionsAsync(dj, true, dj.DisplayName, dj.Permissions));
            Check(backend.Writes == 0, "Ein vorgeladener Inhaberstand erlaubt Änderungen nach Rechteentzug.");
        }
        using (var backend = new FixtureBackend())
        {
            var clock = new SessionClock();
            using var session = new AdministrationSession(backend.Client(), clock);
            var accounts = await session.LoadPermissionAccountsAsync();
            await session.LoadPermissionAccountsAsync();
            Check(backend.PermissionLists == 1, "Die warme Kontenliste wird erneut geladen.");
            clock.Advance(TimeSpan.FromSeconds(61));
            await session.LoadPermissionAccountsAsync();
            Check(backend.PermissionLists == 2, "Ein abgelaufener Kontenstand wird weiterverwendet.");
            session.InvalidateReads();
            await session.LoadPermissionAccountsAsync();
            Check(backend.PermissionLists == 3, "Neu laden verwendet einen alten Kontenstand.");
            var dj = accounts.Single(a => a.Uid == "dj-fixture");
            await session.SavePermissionsAsync(dj, true, dj.DisplayName, dj.Permissions);
            var updated = await session.LoadPermissionAccountsAsync();
            Check(backend.PermissionLists == 4 && updated.Single(a => a.Uid == dj.Uid).Revision > dj.Revision, "Nach dem Speichern wird eine alte Rechteversion angezeigt.");
            backend.DenyWrite = true;
            await Reject<InvalidOperationException>(() => session.SavePermissionsAsync(dj, true, dj.DisplayName, dj.Permissions));
            await session.LoadPermissionAccountsAsync();
            Check(backend.PermissionLists == 5, "Ein fehlgeschlagener Schreibvorgang lässt alte Lesestände bestehen.");
            await session.LoadDjServerAccessAsync(dj.Uid);
            clock.Advance(TimeSpan.FromSeconds(31));
            await session.LoadDjServerAccessAsync(dj.Uid);
            Check(backend.AccessReads == 2, "Ein abgelaufener DJ-Zugang bleibt im Lesecache gültig.");
        }
        using (var backend = new FixtureBackend { Malformed = true })
        using (var session = new AdministrationSession(backend.Client()))
        {
            await Reject<System.IO.InvalidDataException>(() => session.LoadOwnPermissionsAsync());
            backend.Malformed = false;
            Check((await session.LoadOwnPermissionsAsync()).CanManagePermissions, "Ein fehlgeschlagener Abruf bleibt dauerhaft im Cache.");
        }
        using (var backend = new FixtureBackend { HistoryGate = new(TaskCreationOptions.RunContinuationsAsynchronously) })
        {
            var session = await AdministrationSession.OpenAsync(backend.Client());
            var pending = session.LoadPermissionHistoryAsync("dj-fixture");
            session.Dispose();
            await Reject<OperationCanceledException>(() => pending);
            await Reject<ObjectDisposedException>(() => session.LoadPermissionAccountsAsync());
        }
        using (var backend = new FixtureBackend { HistoryGate = new(TaskCreationOptions.RunContinuationsAsynchronously) })
        {
            var session = await AdministrationSession.OpenAsync(backend.Client());
            var window = new MainWindow(session, session, "inhaber@example.invalid");
            var permissions = (PermissionsView)window.FindName("PermissionsWorkspace");
            Check(await permissions.InitializeAsync(session, session).WaitAsync(TimeSpan.FromSeconds(2)) && !permissions.IsBusy && ((Grid)permissions.FindName("EditorPanel")).IsEnabled,
                "Die Rechteansicht wartet vor der Bedienung auf den Verlauf.");
            Check(backend.PermissionLists == 1, "Die erste Rechteansicht verwirft die beim Login geladene Kontenliste.");
            backend.HistoryGate.SetResult();
            window.Close();
        }
    }
}
