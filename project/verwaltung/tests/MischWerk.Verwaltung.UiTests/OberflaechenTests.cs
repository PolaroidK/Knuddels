using System.IO;
using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Automation.Provider;
using System.Windows.Controls;
using System.Windows.Shell;
using MischWerk.Verwaltung.Core.Models;
using MischWerk.Verwaltung.Core.Services;
using MischWerk.Verwaltung.Views;
using static MischWerk.Verwaltung.UiTests.Oberflaeche;

namespace MischWerk.Verwaltung.UiTests;

/// <summary>Stufe 3 (oberflaeche): echte WPF-Ansichten mit synthetischen Konten.</summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class OberflaechenTests
{
    [Fact(DisplayName = "Hauptfenster und Anmeldung verwenden die gemeinsame MischWerk-Fensterhülle und Schrift")]
    public Task Fensterhuelle() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync();
        Assert.True(place.Window.WindowStyle == WindowStyle.None && WindowChrome.GetWindowChrome(place.Window) is not null, "Die gemeinsame MischWerk-Fensterhülle fehlt.");
        Assert.True(place.Window.FontFamily.Source == "Bahnschrift", "Die MischWerk-Schrift wird nicht verwendet.");
        var login = new LoginWindow();
        try
        {
            Assert.True(login.WindowStyle == WindowStyle.None && !((WindowTitleBar)((Grid)login.Content).Children[0]).ShowMaximize, "Die Anmeldung verwendet nicht die kompakte Fensterhülle.");
        }
        finally { login.Close(); }
    });

    [Fact(DisplayName = "Die Rechteansicht zeigt den getrennten Musikvertrag ohne Empfangsschalter")]
    public Task Musikvertrag() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync();
        var choices = Choices(place.Permissions);
        Assert.True(choices.Length == 27 && choices.Count(item => item.Key.StartsWith("music", StringComparison.Ordinal)) == 3
            && choices.All(item => item.Key != "musicUse"), "Die Verwaltung zeigt keinen getrennten Musikvertrag oder einen Empfangsschalter.");
    });

    [Fact(DisplayName = "Inhaberfreigaben sind sichtbar, gesperrt und unverändert; das Namensspeichern schreibt nur setName")]
    public Task Inhaberfreigaben() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync();
        var view = place.Permissions; var backend = place.Backend;
        var choices = Choices(view);
        var items = (ItemsControl)view.FindName("PermissionItems");
        var enabled = (CheckBox)view.FindName("EnabledInput");
        var save = (Button)view.FindName("SaveButton");
        var name = (TextBox)view.FindName("AccountNameInput");
        var owner = place.Accounts.Items.Single(account => account.IsOwner);
        await place.SelectAsync(account => account.IsOwner);
        Assert.True(items.Visibility == Visibility.Visible && items.Items.Count == choices.Length && !items.IsEnabled,
            "Die Inhaberfreigaben sind nicht sichtbar oder bearbeitbar.");
        Assert.True(choices.All(choice => choice.IsGranted == owner.Permissions[choice.Key]) && choices.All(choice => choice.IsGranted),
            "Die angezeigten Inhaberfreigaben weichen von der bestätigten Serverantwort ab.");
        Assert.True(enabled.Visibility == Visibility.Visible && !enabled.IsEnabled && enabled.IsChecked == owner.Enabled,
            "Der feste Arbeitszugang des Inhabers ist ausgeblendet, veränderbar oder falsch angezeigt.");
        Assert.True(choices.Single(choice => choice.Key == "musicMetadataEdit").Label.Contains("Ramp", StringComparison.Ordinal),
            "Ramp fehlt im sichtbaren Namen der Musikdatenfreigabe.");
        Assert.True(!view.HasUnsavedChanges && !save.IsEnabled, "Die Auswahl des Inhabers erzeugt ungespeicherte Änderungen.");

        Layout(view, new Size(820, 600));
        var presenter = (ContentPresenter)items.ItemContainerGenerator.ContainerFromIndex(0);
        // Die tatsächlich erzeugte Karte prüfen, einschließlich Tastatur-/Automatisierungsschutz.
        var checkbox = (CheckBox)presenter.ContentTemplate.FindName("PermissionToggle", presenter);
        var toggle = (IToggleProvider)new CheckBoxAutomationPeer(checkbox).GetPattern(PatternInterface.Toggle);
        Assert.Throws<System.Windows.Automation.ElementNotEnabledException>(toggle.Toggle);
        Assert.True(!view.HasUnsavedChanges && choices.All(choice => choice.IsGranted), "Eine gesperrte Inhaberkarte wurde verändert.");
        view.DiscardChanges();
        Assert.True(choices.All(choice => choice.IsGranted) && !view.HasUnsavedChanges, "Verwerfen verliert die Inhaberanzeige.");

        string? confirmation = null;
        view.ConfirmAction = (message, _) => { confirmation = message; return true; };
        var rightsBefore = backend.Rights.ToDictionary(pair => pair.Key, pair => pair.Value);
        var writesBefore = backend.Writes;
        name.Text = "Inhaber Nord";
        await Arbeitsplatz.Click(view, "SaveButton");
        Assert.True(backend.Writes == writesBefore + 1 && backend.LastWrite!.Value.GetProperty("operation").GetString() == "setName"
            && !backend.LastWrite.Value.TryGetProperty("permissions", out _) && backend.Rights.All(pair => rightsBefore[pair.Key] == pair.Value),
            "Das Speichern des Inhabernamens schreibt oder verändert Freigaben.");
        Assert.True(confirmation is not null && !confirmation.Contains("Freigeben:") && !confirmation.Contains("Entziehen:")
            && !view.HasUnsavedChanges && items.Visibility == Visibility.Visible && !items.IsEnabled,
            "Das Speichern des Inhabernamens behandelt feste Freigaben als Änderung oder verliert die Ansicht.");

        await place.SelectAsync(account => account.Uid == "dj-fixture");
        Assert.True(items.IsEnabled && enabled.IsEnabled && choices.All(choice => choice.IsGranted == backend.Rights[choice.Key]),
            "Nach dem Inhaberwechsel bleiben fremde Freigaben gesperrt oder übernehmen Inhaberrechte.");
    });

    [Fact(DisplayName = "Die Profilzuordnung zeigt den Profilnamen und speichert über den geschützten Dienst")]
    public Task Profilzuordnung() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync();
        var view = place.Permissions;
        await place.SelectAsync(account => account.Uid == "dj-fixture");
        ((TabControl)view.FindName("PermissionTabs")).SelectedItem = view.FindName("BindingTab"); await Task.Delay(20);
        var profileSelector = (ComboBox)view.FindName("ProfileSelector");
        Assert.True(profileSelector.SelectedItem is EditorialProfile selectedProfile && selectedProfile.Id == "profile-one", "Die Profilzuordnung wird nicht angezeigt.");
        Assert.True(profileSelector.SelectedItem?.ToString() == "Studio Süd", "Die Profilzuordnung zeigt technische Daten statt des Profilnamens.");
        Assert.True(((Button)view.FindName("BindingSaveButton")).IsEnabled, "Die Profilzuordnung ist nicht bedienbar.");
        await Arbeitsplatz.Click(view, "BindingSaveButton");
        Assert.True(place.Backend.LastWrite!.Value.GetProperty("operation").GetString() == "setEditorialBinding", "Die Profilzuordnung wird nicht über den geschützten Dienst gespeichert.");
    });

    [Fact(DisplayName = "Gesperrte Konten sind gesperrt; ein Rechtekonflikt behält die Auswahl und Verwerfen stellt den Namen wieder her")]
    public Task KonfliktUndVerwerfen() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync();
        var view = place.Permissions;
        await place.SelectAsync(account => account.AccountDisabled);
        Assert.False(((FrameworkElement)view.FindName("EditorPanel")).IsEnabled, "Gesperrtes Konto ist bearbeitbar.");
        await place.SelectAsync(account => account.Uid == "dj-fixture");
        var nameInput = (TextBox)view.FindName("AccountNameInput");
        nameInput.Text = "Ungespeicherter Name";
        Assert.True(view.HasUnsavedChanges, "Änderung wurde nicht als ungespeichert erkannt.");
        view.ConfirmAction = (_, _) => true;
        place.Backend.DenyWrite = true;
        await Arbeitsplatz.Click(view, "SaveButton");
        Assert.True(view.HasUnsavedChanges && ((TextBlock)view.FindName("StatusText")).Text.Contains("inzwischen geändert"), "Ein Rechtekonflikt verliert die Auswahl oder meldet Erfolg.");
        place.Backend.DenyWrite = false; view.DiscardChanges();
        Assert.True(!view.HasUnsavedChanges && nameInput.Text == "Studio Süd", "Verwerfen stellt den bestätigten Namen nicht wieder her.");
    });

    [Fact(DisplayName = "Das DJ-Passwortauge zeigt und verdeckt das Passwort; Kontowechsel und Verlassen verdecken beziehungsweise leeren es")]
    public Task DjPasswort() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync(withDj: true);
        var dj = place.Dj;
        var password = (PasswordBox)dj.FindName("PasswordInput");
        Assert.True(password.Password == "synthetisches-passwort", "DJ-Passwort ist nicht geladen.");
        await Arbeitsplatz.Click(dj, "EyeButton", 0);
        Assert.True(((TextBox)dj.FindName("VisiblePasswordInput")).Visibility == Visibility.Visible, "Passwortauge funktioniert nicht.");
        ((ComboBox)dj.FindName("AccountSelector")).SelectedIndex = 1; await Task.Delay(10);
        Assert.True(((TextBox)dj.FindName("VisiblePasswordInput")).Visibility == Visibility.Collapsed, "Kontowechsel lässt Passwort sichtbar.");
        dj.ClearSecrets();
        Assert.True(password.Password.Length == 0, "Passwort blieb beim Verlassen erhalten.");
    });

    [Fact(DisplayName = "Navigation und Versionsanzeige überlagern sich nicht; Speicheraktionen bleiben bei Mindestgröße erreichbar")]
    public Task Fenstergroessen() => WpfHost.Run(async () =>
    {
        using var place = await Arbeitsplatz.OpenAsync(withDj: true);
        var root = place.Root;
        foreach (var size in new[] { new Size(1280, 800), new Size(1040, 660) })
        {
            Layout(root, size);
            Assert.True(root.ActualWidth == size.Width, "Fensterlayout weicht ab.");
            var footer = (FrameworkElement)place.Window.FindName("SidebarFooter");
            var navigation = (FrameworkElement)place.Window.FindName("CreateButton");
            Assert.True(Bounds(footer, root).Top > Bounds(navigation, root).Bottom, "Versionsanzeige und Navigation überlagern sich.");
        }
        foreach (var (buttonName, viewName, saveName) in new[] { ("PermissionsButton", "PermissionsWorkspace", "SaveButton"), ("DjButton", "DjWorkspace", "SaveButton"), ("CreateButton", "CreateWorkspace", "CreateButton") })
        {
            await Arbeitsplatz.Click(place.Window, buttonName);
            Layout(root, new Size(1040, 700));
            var view = (FrameworkElement)place.Window.FindName(viewName);
            var bounds = Bounds((FrameworkElement)view.FindName(saveName), root);
            Assert.True(bounds.Width > 0 && bounds.Height > 0 && bounds.Left >= 220 && bounds.Right <= 1040 && bounds.Top >= 42 && bounds.Bottom <= 700,
                "Eine Speicheraktion liegt bei minimaler Fenstergröße außerhalb der Arbeitsfläche: " + viewName);
        }
    });

    [Fact(DisplayName = "Der Änderungsverlauf wird verständlich formatiert")]
    public Task VerlaufFormatiert() => WpfHost.Run(async () =>
    {
        using var backend = new Tests.FixtureBackend(); using var client = backend.Client();
        var history = await client.LoadPermissionHistoryAsync("dj-fixture");
        Assert.True(PermissionsView.FormatHistory(history).EndsWith("Musikbestand nutzen: freigegeben", StringComparison.Ordinal), "Der Änderungsverlauf wird nicht verständlich formatiert.");
    });

    [Fact(DisplayName = "Die Rechteansicht ist mit dem Anmeldestand sofort bedienbar und wartet nicht auf den Verlauf")]
    public Task RechteansichtOhneWartezeit() => WpfHost.Run(async () =>
    {
        using var backend = new Tests.FixtureBackend { HistoryGate = new(TaskCreationOptions.RunContinuationsAsynchronously) };
        using var session = await AdministrationSession.OpenAsync(backend.Client());
        var window = new MainWindow(session, session, "inhaber@example.invalid");
        try
        {
            var permissions = (PermissionsView)window.FindName("PermissionsWorkspace");
            Assert.True(await permissions.InitializeAsync(session, session).WaitAsync(TimeSpan.FromSeconds(2)) && !permissions.IsBusy && ((Grid)permissions.FindName("EditorPanel")).IsEnabled,
                "Die Rechteansicht wartet vor der Bedienung auf den Verlauf.");
            Assert.True(backend.PermissionLists == 1, "Die erste Rechteansicht verwirft die beim Login geladene Kontenliste.");
        }
        finally { backend.HistoryGate.SetResult(); window.Close(); }
    });

    static PermissionChoice[] Choices(PermissionsView view) => ((ItemsControl)view.FindName("PermissionItems")).Items.Cast<PermissionChoice>().ToArray();
}
