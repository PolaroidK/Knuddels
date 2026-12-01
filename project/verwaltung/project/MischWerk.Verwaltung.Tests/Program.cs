using System.IO;
using System.Net.Http;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using System.Windows.Shell;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;
using MischWerk.Verwaltung.Views;

namespace MischWerk.Verwaltung.Tests;

static partial class Program
{
    static int _checks;
    [STAThread]
    static int Main(string[] args)
    {
        var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
        app.Resources.MergedDictionaries.Add(new ResourceDictionary { Source = new Uri("pack://application:,,,/MischWerk.Verwaltung;component/Design/Colors.xaml") });
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext());
        var task = RunAsync(args);
        var frame = new DispatcherFrame();
        _ = task.ContinueWith(_ => app.Dispatcher.BeginInvoke(() => frame.Continue = false), TaskScheduler.Default);
        Dispatcher.PushFrame(frame);
        try { task.GetAwaiter().GetResult(); Console.WriteLine($"{_checks} Prüfungen bestanden."); return 0; }
        catch (Exception ex) { Console.Error.WriteLine(ex); return 1; }
    }
    static void Check(bool value, string message) { if (!value) throw new Exception(message); _checks++; }
    static async Task Reject<T>(Func<Task> operation) where T : Exception
    {
        try { await operation(); } catch (T) { _checks++; return; }
        throw new Exception("Erwartete Ablehnung fehlt: " + typeof(T).Name);
    }
    static async Task RunAsync(string[] args)
    {
        // Ein ungültiges Screenshot-Ziel bricht vor allen Prüfungen ab.
        var screenshotTarget = ScreenshotTarget(args);
        CheckScreenshotTargets();
        using (var backend = new FixtureBackend())
        using (var client = backend.Client())
        {
            Check((await client.LoadOwnPermissionsAsync()).Catalog.Count == 27, "Siebenundzwanzig getrennte Fachrechte erwartet.");
            var accounts = await client.LoadPermissionAccountsAsync();
            Check(accounts.Count == 3 && accounts[0].IsOwner && accounts.Any(a => a.AccountDisabled), "Vollständige Kontenliste mit Inhaber und gesperrtem Konto erwartet.");
            var dj = accounts.Single(a => a.Uid == "dj-fixture");
            var binding = await client.LoadEditorialBindingAsync(dj.Uid);
            Check(binding.ProfileId == "profile-one" && binding.Nick == "StudioSued" && binding.Revision == 1, "Profilzuordnung ist unvollständig.");
            await client.SaveEditorialBindingAsync(dj.Uid, binding.ProfileId, binding.Revision);
            Check(backend.LastWrite!.Value.GetProperty("expectedRevision").GetInt64() == 1, "Revisionsschutz der Profilzuordnung fehlt.");
            foreach (var (incomplete, stale) in new[] { (true, false), (false, true) })
            {
                backend.IncompleteBinding = incomplete; backend.StaleBindingSave = stale;
                try
                {
                    await client.SaveEditorialBindingAsync(dj.Uid, binding.ProfileId, binding.Revision);
                    throw new Exception("Eine unvollständige Bestätigung der Profilzuordnung wurde akzeptiert.");
                }
                catch (InvalidDataException ex) { Check(ex.Message.Contains("Profilzuordnung nicht vollständig bestätigt", StringComparison.Ordinal), "Die fehlende Bestätigung der Profilzuordnung ist nicht verständlich gemeldet."); }
            }
            backend.StaleBindingSave = false; backend.IncompleteBinding = true;
            try
            {
                await client.LoadEditorialBindingAsync(dj.Uid);
                throw new Exception("Eine unvollständige Profilzuordnung wurde geladen.");
            }
            catch (InvalidDataException ex) { Check(ex.Message.Contains("Profilzuordnung konnte nicht vollständig geladen", StringComparison.Ordinal), "Eine unvollständige Profilzuordnung ist nicht verständlich gemeldet."); }
            backend.IncompleteBinding = false;
            await client.SavePermissionsAsync(dj, true, "Studio Süd", FixtureBackend.Catalog.ToDictionary(x => x.Key, x => x.Key == "musicPublish"));
            Check(backend.LastWrite!.Value.GetProperty("expectedRevision").GetInt64() == dj.Revision && backend.LastWrite.Value.GetProperty("expectedNameRevision").GetInt64() == dj.NameRevision, "Konfliktschutz für Rechte und Namen fehlt.");
            Check(backend.Rights.Count(x => x.Value) == 1 && backend.Rights["musicPublish"], "Fachrechte wurden ungewollt gekoppelt.");
            foreach (var key in FixtureBackend.Catalog.Select(item => item.Key))
            {
                await client.SavePermissionsAsync(dj, true, "Studio Süd", FixtureBackend.Catalog.ToDictionary(item => item.Key, item => item.Key == key));
                Check(backend.Rights.Count(item => item.Value) == 1 && backend.Rights[key], "Eine Einzelfreigabe verändert andere Fachrechte.");
            }
            await client.SavePrivateAccountNameAsync(dj.Uid, "Süd", nameRevision: dj.NameRevision);
            Check(backend.LastWrite!.Value.GetProperty("expectedNameRevision").GetInt64() == 2, "Namensrevision fehlt.");
            backend.DenyWrite = true;
            await Reject<InvalidOperationException>(() => client.SavePermissionsAsync(dj, true, "Alt", backend.Rights));
            backend.DenyWrite = false;
            var access = await client.LoadDjServerAccessAsync(dj.Uid);
            Check(access is { Port: 8443, Password: "synthetisches-passwort", Mountpoint: "/dj07" }, "DJ-Zugang wurde verändert.");
            await client.SaveDjServerAccessAsync(dj.Uid, access!);
            Check(backend.LastWrite!.Value.GetProperty("fields").GetProperty("password").GetProperty("stringValue").GetString() == access!.Password, "DJ-Passwort verändert.");
            var before = backend.Writes;
            await Reject<InvalidDataException>(() => client.SaveDjServerAccessAsync(dj.Uid, access! with { Mountpoint = "/fremd" }));
            await Reject<InvalidDataException>(() => client.LoadDjServerAccessAsync("../other"));
            Check(backend.Writes == before, "Ungültiger DJ-Zugang wurde geschrieben.");
            backend.IncompleteDjSave = true;
            await Reject<InvalidDataException>(() => client.SaveDjServerAccessAsync(dj.Uid, access!));
            backend.IncompleteDjSave = false;
            Check(await client.LoadDjKnuddelsNickAsync(dj.Uid) == "StudioSued", "Nickabruf fehlerhaft.");
            Check(await client.SaveDjKnuddelsNickAsync(dj.Uid, "  StudioSüd  ") == "StudioSüd", "Nicknormalisierung fehlerhaft.");
            Check(await client.SaveDjKnuddelsNickAsync(dj.Uid, "") == "", "Nick ließ sich nicht aufheben.");
            await Reject<InvalidDataException>(() => client.SaveDjKnuddelsNickAsync(dj.Uid, "Bad\nNick"));
            var history = await client.LoadPermissionHistoryAsync(dj.Uid);
            Check(history.Count == 1 && history[0].Changes.Single() is { Label: "Musikbestand nutzen", Granted: true } && !history[0].NameChanged
                && history[0].ChangedAt == DateTimeOffset.FromUnixTimeMilliseconds(1794564000000L), "Änderungsverlauf ist unvollständig.");
            Check(PermissionsView.FormatHistory(history).EndsWith("Musikbestand nutzen: freigegeben", StringComparison.Ordinal), "Der Änderungsverlauf wird nicht verständlich formatiert.");
            var created = await client.CreateFirebaseAccountAsync("neu@example.invalid");
            Check(created.Uid == "new-fixture", "Neues Konto wurde nicht bestätigt.");
            await client.RequestPasswordResetEmailAsync(created.Email);
            Check(backend.LastLocale == "de", "Passwort-E-Mail ist nicht deutsch angefordert.");
            before = backend.Writes;
            backend.Owner = false;
            await Reject<UnauthorizedAccessException>(() => client.SavePermissionsAsync(dj, true, "Süd", backend.Rights));
            await Reject<UnauthorizedAccessException>(() => client.SaveDjServerAccessAsync(dj.Uid, access!));
            Check(backend.Writes == before, "Entzogene Inhaberschaft wurde innerhalb der Sitzung weiterverwendet.");
        }
        using (var backend = new FixtureBackend { Owner = false })
        using (var client = backend.Client())
        {
            Check(!(await client.LoadOwnPermissionsAsync()).CanManagePermissions, "Fremdkonto erhielt Inhaberschaft.");
            await Reject<UnauthorizedAccessException>(() => client.LoadPermissionAccountsAsync());
            await Reject<UnauthorizedAccessException>(() => client.CreateFirebaseAccountAsync("x@example.invalid"));
            await Reject<UnauthorizedAccessException>(() => client.LoadDjServerAccessAsync("dj-fixture"));
            await Reject<UnauthorizedAccessException>(() => client.SaveDjKnuddelsNickAsync("dj-fixture", "Nick"));
            Check(backend.Writes == 0 && backend.PermissionLists == 0, "Fremdkonto hat Verwaltungsdaten erreicht.");
        }
        using (var backend = new FixtureBackend { ExpiredOnce = true })
        using (var client = backend.Client()) { Check((await client.LoadOwnPermissionsAsync()).CanManagePermissions && backend.Refreshes == 1, "401 wurde nicht mit erneuerter Sitzung wiederholt."); }
        using (var backend = new FixtureBackend { WrongRefreshUid = true })
        using (var client = backend.Client(FixtureBackend.Session with { ExpiresAt = DateTimeOffset.MinValue }))
        { await Reject<UnauthorizedAccessException>(() => client.LoadOwnPermissionsAsync()); Check(backend.PermissionLists == 0, "Fremde erneuerte Sitzung wurde genutzt."); }
        using (var backend = new FixtureBackend { RepeatedPage = true })
        using (var client = backend.Client()) { await Reject<InvalidDataException>(() => client.LoadPermissionAccountsAsync()); }
        using (var backend = new FixtureBackend { Malformed = true })
        using (var client = backend.Client()) { await Reject<InvalidDataException>(() => client.LoadOwnPermissionsAsync()); }
        using (var backend = new FixtureBackend { WrongCatalog = true })
        using (var client = backend.Client()) { await Reject<InvalidDataException>(() => client.LoadOwnPermissionsAsync()); }
        using (var backend = new FixtureBackend { LegacyCatalog = true })
        using (var client = backend.Client()) { await Reject<InvalidDataException>(() => client.LoadOwnPermissionsAsync()); }
        using (var backend = new FixtureBackend { IncompletePermissions = true })
        using (var client = backend.Client())
        {
            await Reject<InvalidDataException>(() => client.LoadPermissionAccountsAsync());
            Check(backend.Writes == 0, "Eine unvollständige Kontoantwort hat Rechte verändert.");
        }
        using (var backend = new FixtureBackend())
        {
            using var identity = new FirebaseIdentityClient(FixtureBackend.Options, backend);
            var session = await identity.SignInAsync("inhaber@example.invalid", "nur-fixture");
            Check(session.UserId == "owner-fixture", "Anmeldung konnte nicht verarbeitet werden.");
        }
        await CheckSessionAsync();
        await CheckViewsAsync(screenshotTarget);
    }
    static async Task CheckViewsAsync(string? screenshotTarget)
    {
        using var backend = new FixtureBackend(); using var client = backend.Client();
        var window = new MainWindow(client, null, "inhaber@example.invalid");
        Check(window.WindowStyle == WindowStyle.None && WindowChrome.GetWindowChrome(window) is not null, "Die gemeinsame MischWerk-Fensterhülle fehlt.");
        Check(window.FontFamily.Source == "Bahnschrift", "Die MischWerk-Schrift wird nicht verwendet.");
        var permissions = (PermissionsView)window.FindName("PermissionsWorkspace");
        Check(await permissions.InitializeAsync(client, null), "Rechteoberfläche wurde nicht initialisiert.");
        var choices = ((ItemsControl)permissions.FindName("PermissionItems")).Items.Cast<PermissionChoice>().ToArray();
        Check(choices.Length == 27 && choices.Count(item => item.Key.StartsWith("music", StringComparison.Ordinal)) == 3
            && choices.All(item => item.Key != "musicUse"), "Die Verwaltung zeigt keinen getrennten Musikvertrag oder einen Empfangsschalter.");
        var selector = (ComboBox)permissions.FindName("AccountSelector");
        var accounts = ((IEnumerable<PermissionAccount>)selector.ItemsSource).ToArray();
        await CheckOwnerPermissionsAsync(permissions, backend, selector, accounts, choices);
        accounts = ((IEnumerable<PermissionAccount>)selector.ItemsSource).ToArray();
        selector.SelectedItem = accounts.Single(a => a.Uid == "dj-fixture"); await Task.Delay(10);
        var tabs = (TabControl)permissions.FindName("PermissionTabs");
        tabs.SelectedItem = permissions.FindName("BindingTab"); await Task.Delay(20);
        var profileSelector = (ComboBox)permissions.FindName("ProfileSelector");
        Check(profileSelector.SelectedItem is EditorialProfile selectedProfile && selectedProfile.Id == "profile-one", "Die Profilzuordnung wird nicht angezeigt.");
        Check(profileSelector.SelectedItem?.ToString() == "Studio Süd", "Die Profilzuordnung zeigt technische Daten statt des Profilnamens.");
        var bindingSave = (Button)permissions.FindName("BindingSaveButton");
        Check(bindingSave.IsEnabled, "Die Profilzuordnung ist nicht bedienbar.");
        bindingSave.RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
        Check(backend.LastWrite!.Value.GetProperty("operation").GetString() == "setEditorialBinding", "Die Profilzuordnung wird nicht über den geschützten Dienst gespeichert.");
        tabs.SelectedIndex = 0;
        selector.SelectedItem = accounts.Single(a => a.AccountDisabled); await Task.Delay(10);
        Check(!((FrameworkElement)permissions.FindName("EditorPanel")).IsEnabled, "Gesperrtes Konto ist bearbeitbar.");
        selector.SelectedItem = accounts.Single(a => a.Uid == "dj-fixture"); await Task.Delay(10);
        var nameInput = (TextBox)permissions.FindName("AccountNameInput");
        nameInput.Text = "Ungespeicherter Name";
        Check(permissions.HasUnsavedChanges, "Änderung wurde nicht als ungespeichert erkannt.");
        permissions.ConfirmAction = (_, _) => true;
        backend.DenyWrite = true;
        ((Button)permissions.FindName("SaveButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
        Check(permissions.HasUnsavedChanges && ((TextBlock)permissions.FindName("StatusText")).Text.Contains("inzwischen geändert"), "Ein Rechtekonflikt verliert die Auswahl oder meldet Erfolg.");
        backend.DenyWrite = false; permissions.DiscardChanges();
        Check(!permissions.HasUnsavedChanges && nameInput.Text == "Studio Süd", "Verwerfen stellt den bestätigten Namen nicht wieder her.");
        var dj = (DjAccessView)window.FindName("DjWorkspace"); await dj.RefreshAsync();
        var djSelector = (ComboBox)dj.FindName("AccountSelector");
        var password = (PasswordBox)dj.FindName("PasswordInput");
        Check(password.Password == "synthetisches-passwort", "DJ-Passwort ist nicht geladen.");
        ((Button)dj.FindName("EyeButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        Check(((TextBox)dj.FindName("VisiblePasswordInput")).Visibility == Visibility.Visible, "Passwortauge funktioniert nicht.");
        djSelector.SelectedIndex = 1; await Task.Delay(10);
        Check(((TextBox)dj.FindName("VisiblePasswordInput")).Visibility == Visibility.Collapsed, "Kontowechsel lässt Passwort sichtbar.");
        dj.ClearSecrets(); Check(password.Password.Length == 0, "Passwort blieb beim Verlassen erhalten.");
        var root = (FrameworkElement)window.Content;
        foreach (var size in new[] { new Size(1280, 800), new Size(1040, 660) })
        {
            root.Measure(size); root.Arrange(new Rect(size)); root.UpdateLayout();
            Check(root.ActualWidth == size.Width, "Fensterlayout weicht ab.");
            var footer = (FrameworkElement)window.FindName("SidebarFooter");
            var navigation = (FrameworkElement)window.FindName("CreateButton");
            Check(footer.TransformToAncestor(root).TransformBounds(new Rect(footer.RenderSize)).Top > navigation.TransformToAncestor(root).TransformBounds(new Rect(navigation.RenderSize)).Bottom,
                "Versionsanzeige und Navigation überlagern sich.");
        }
        foreach (var (buttonName, viewName, saveName) in new[] { ("PermissionsButton", "PermissionsWorkspace", "SaveButton"), ("DjButton", "DjWorkspace", "SaveButton"), ("CreateButton", "CreateWorkspace", "CreateButton") })
        {
            ((Button)window.FindName(buttonName)).RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
            root.Measure(new Size(1040, 700)); root.Arrange(new Rect(0, 0, 1040, 700)); root.UpdateLayout();
            var view = (FrameworkElement)window.FindName(viewName);
            var action = (FrameworkElement)view.FindName(saveName);
            var bounds = action.TransformToAncestor(root).TransformBounds(new Rect(action.RenderSize));
            Check(bounds.Width > 0 && bounds.Height > 0 && bounds.Left >= 220 && bounds.Right <= 1040 && bounds.Top >= 42 && bounds.Bottom <= 700, "Eine Speicheraktion liegt bei minimaler Fenstergröße außerhalb der Arbeitsfläche: " + viewName);
        }
        ((Button)window.FindName("OverviewButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        var login = new LoginWindow();
        Check(login.WindowStyle == WindowStyle.None && !((WindowTitleBar)((Grid)login.Content).Children[0]).ShowMaximize, "Die Anmeldung verwendet nicht die kompakte Fensterhülle.");
        if (screenshotTarget is not null)
        {
            var output = screenshotTarget; Directory.CreateDirectory(output);
            Capture(root, Path.Combine(output, "verwaltung-uebersicht.png"), new Size(1280, 800));
            ((Button)window.FindName("PermissionsButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-berechtigungen.png"), new Size(1280, 800));
            ((TabControl)permissions.FindName("PermissionTabs")).SelectedItem = permissions.FindName("BindingTab"); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-profilzuordnung.png"), new Size(1280, 800));
            ((TabControl)permissions.FindName("PermissionTabs")).SelectedIndex = 0;
            selector.SelectedItem = ((IEnumerable<PermissionAccount>)selector.ItemsSource).Single(a => a.IsOwner); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-inhaberrechte.png"), new Size(1280, 800));
            selector.SelectedItem = ((IEnumerable<PermissionAccount>)selector.ItemsSource).Single(a => a.Uid == "dj-fixture"); await Task.Delay(20);
            ((Button)window.FindName("DjButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
            djSelector.SelectedItem = ((IEnumerable<PermissionAccount>)djSelector.ItemsSource).Single(a => a.Uid == "dj-fixture"); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-dj-zugaenge.png"), new Size(1280, 800));
            ((TabControl)dj.FindName("EditorPanel")).SelectedIndex = 1;
            Capture(root, Path.Combine(output, "verwaltung-wunschregie.png"), new Size(1280, 800));
            ((TabControl)dj.FindName("EditorPanel")).SelectedIndex = 0;
            ((Button)window.FindName("CreateButton")).RaiseEvent(new RoutedEventArgs(Button.ClickEvent)); await Task.Delay(20);
            Capture(root, Path.Combine(output, "verwaltung-konto-anlegen.png"), new Size(1280, 800));
            var content = (FrameworkElement)login.Content; content.Measure(new Size(460, double.PositiveInfinity));
            Capture(content, Path.Combine(output, "verwaltung-anmeldung.png"), new Size(460, Math.Ceiling(content.DesiredSize.Height)));
        }
        login.Close();
        window.Close();
    }
    /// <summary>Liest das Ziel von --screenshots; zulässig sind nur absolute Ziele in den beiden vorgesehenen Ablagen.</summary>
    static string? ScreenshotTarget(string[] args)
    {
        var index = Array.IndexOf(args, "--screenshots");
        if (index < 0) return null;
        if (index + 1 >= args.Length) throw new ArgumentException("--screenshots benötigt ein absolutes Zielverzeichnis.");
        return ValidateScreenshotTarget(args[index + 1], FindRepositoryRoot());
    }
    static string ValidateScreenshotTarget(string target, string repositoryRoot)
    {
        if (!Path.IsPathFullyQualified(target)) throw new ArgumentException("Das Screenshot-Ziel muss ein absoluter Pfad sein: " + target);
        var full = Path.TrimEndingDirectorySeparator(Path.GetFullPath(target));
        var preview = Path.Combine(repositoryRoot, "build", "verwaltung") + Path.DirectorySeparatorChar;
        var documentation = Path.Combine(repositoryRoot, "project", "verwaltung", "project", "docs", "screenshots");
        if (full.StartsWith(preview, StringComparison.OrdinalIgnoreCase) || string.Equals(full, documentation, StringComparison.OrdinalIgnoreCase)) return full;
        throw new ArgumentException("Screenshots dürfen nur unter build/verwaltung/ oder nach project/verwaltung/project/docs/screenshots im Repository-Stamm entstehen: " + full);
    }
    static string FindRepositoryRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
            if (File.Exists(Path.Combine(directory.FullName, "agent-rules.json")) && Directory.Exists(Path.Combine(directory.FullName, "project", "verwaltung")))
                return directory.FullName;
        throw new InvalidOperationException("Der Repository-Stamm für Screenshot-Ziele wurde nicht gefunden.");
    }
    static void CheckScreenshotTargets()
    {
        const string root = @"C:\Prüf Stamm";
        Check(ValidateScreenshotTarget(@"C:\Prüf Stamm\build\verwaltung\screenshots\", root) == @"C:\Prüf Stamm\build\verwaltung\screenshots"
            && ValidateScreenshotTarget(@"C:\Prüf Stamm\project\verwaltung\project\docs\screenshots", root) == @"C:\Prüf Stamm\project\verwaltung\project\docs\screenshots",
            "Zulässige Screenshot-Ziele werden abgewiesen.");
        foreach (var target in new[] { "project/docs/screenshots", @"build\verwaltung\screenshots", @"C:\Prüf Stamm\build\verwaltung\..\fremd", @"C:\Prüf Stamm\build\verwaltung",
            @"C:\Prüf Stamm\project\verwaltung\project\docs", @"C:\Prüf Stamm\project\verwaltung\project\docs\screenshots\unterordner", @"D:\Anderswo\build\verwaltung\screenshots" })
        {
            var rejected = false;
            try { ValidateScreenshotTarget(target, root); } catch (ArgumentException) { rejected = true; }
            Check(rejected, "Ein unzulässiges Screenshot-Ziel wird akzeptiert: " + target);
        }
    }
    static void Capture(FrameworkElement root, string path, Size size)
    {
        root.Measure(size); root.Arrange(new Rect(size)); root.UpdateLayout();
        var bitmap = new RenderTargetBitmap((int)size.Width, (int)size.Height, 96, 96, PixelFormats.Pbgra32); bitmap.Render(root);
        var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bitmap)); using var file = File.Create(path); encoder.Save(file);
    }
}
