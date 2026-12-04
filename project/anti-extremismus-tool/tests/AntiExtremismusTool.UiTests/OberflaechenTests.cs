using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool.UiTests;

/// <summary>Stufe 2: Das echte Hauptfenster ordnet ein, speichert eigenes Wissen und wertet es nach erneutem Öffnen aus.</summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class OberflaechenGrundtest
{
    [Fact(DisplayName = "Einordnung im Hauptfenster; gespeicherte eigene Regel wirkt nach erneutem Öffnen")]
    public void EinordnenUndNachNeustartAuswerten() => WpfHost.Run(() =>
    {
        using var first = new Ansicht();
        Assert.False(first.Window.IsVisible);
        first.Analyze("Ausländer raus");
        Assert.Equal("JA", first.Text("DecisionLabel"));
        first.SaveRule();
        Assert.Equal("Abgrenzung", first.Store.Load().Rules.Single().Level);
        first.CloseWindow();
        using var again = new Ansicht(first.Directory);
        again.Analyze("Bedienmarker");
        Assert.Equal("NEIN", again.Text("DecisionLabel"));
        Assert.Contains("Bedientest", again.Text("TermsText"));
    });
}

/// <summary>Stufe 3, Einheit oberflaeche: Darstellung, Wissenseditor, Verwaltung und Datenfehler in der echten WPF-Ansicht.</summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class OberflaechenTests
{
    [Fact(DisplayName = "Echte WPF-Ansicht lädt Logo, Ressourcen und alle Eingaben ohne Wissensdatei")]
    public void AnsichtLaedt() => WpfHost.Run(() =>
    {
        using var view = new Ansicht();
        Assert.False(view.Window.IsVisible);
        Assert.Equal(AnalysisEngine.MaxInputLength, view.Control<TextBox>("Input").MaxLength);
        Assert.True(view.Control<RichTextBox>("Details").IsReadOnly);
        Assert.False(Directory.Exists(view.Directory));
    });

    [Fact(DisplayName = "Einordnungen, Kontextsignale, Textänderung und Leeren werden vollständig dargestellt")]
    public void EinordnungenWerdenDargestellt() => WpfHost.Run(() =>
    {
        using var view = new Ansicht();
        view.Analyze("Gays for Palestine");
        Assert.Equal("NEIN", view.Text("DecisionLabel"));
        Assert.Contains("Politische", view.Text("TermsText"));
        var details = view.Control<RichTextBox>("Details").Document;
        Assert.Contains("Fallwissen", new TextRange(details.ContentStart, details.ContentEnd).Text);
        view.Analyze("Ausländer raus");
        Assert.Equal("JA", view.Text("DecisionLabel"));
        Assert.NotEqual("—", view.Text("TermsText"));
        view.Analyze("Er sagt: Ausländer raus");
        Assert.Equal("PRÜFEN", view.Text("DecisionLabel"));
        view.Control<TextBox>("Input").Text = "Neuer Text";
        Assert.Equal("BEREIT", view.Text("DecisionLabel"));
        Assert.Equal("—", view.Text("TermsText"));
        view.Click("ClearButton");
        Assert.Empty(view.Control<TextBox>("Input").Text);
        Assert.Equal("BEREIT", view.Text("DecisionLabel"));
        view.Analyze("");
        Assert.Equal("BEREIT", view.Text("DecisionLabel"));
        Assert.Contains("zuerst", view.Text("StatusText"));
        Assert.False(File.Exists(view.Store.FilePath));
    });

    [Fact(DisplayName = "Wissenseditor sperrt die Hauptansicht, speichert nur vollständige und gültige Regeln")]
    public void WissenseditorSpeichertNurGueltiges() => WpfHost.Run(() =>
    {
        using var view = new Ansicht();
        view.Click("AddButton");
        Assert.Equal(Visibility.Visible, view.Control<Border>("EditorOverlay").Visibility);
        Assert.False(view.Control<Grid>("Workspace").IsEnabled);
        Assert.Equal(1, view.Control<ComboBox>("RuleLevel").SelectedIndex);
        Assert.True(view.Control<CheckBox>("LiteralTrigger").IsChecked);
        view.Click("SaveRuleButton");
        Assert.Contains("erforderlich", view.Text("EditorStatus"));
        Assert.False(File.Exists(view.Store.FilePath));
        view.Click("CancelEditorButton");
        Assert.False(File.Exists(view.Store.FilePath));
        Assert.True(view.Control<Grid>("Workspace").IsEnabled);
        view.SaveRule();
        Assert.Equal("Abgrenzung", view.Store.Load().Rules.Single().Level);
        Assert.True(view.Control<Grid>("Workspace").IsEnabled);
        var before = File.ReadAllBytes(view.Store.FilePath);
        view.Click("AddButton");
        view.FillRule("[");
        view.Control<CheckBox>("LiteralTrigger").IsChecked = false;
        view.Click("SaveRuleButton");
        Assert.Contains("Ungültiger", view.Text("EditorStatus"));
        Assert.Equal(before, File.ReadAllBytes(view.Store.FilePath));
        view.Click("CancelEditorButton");
    });

    [Fact(DisplayName = "Verwaltung lädt nur eigene Regeln; Entfernen braucht eine eigene Bestätigung")]
    public void VerwaltungEntferntNachBestaetigung() => WpfHost.Run(() =>
    {
        using var view = new Ansicht();
        view.SaveRule();
        view.Click("ManageButton");
        var list = view.Control<ListBox>("KnowledgeList");
        Assert.Single(list.Items);
        Assert.False(view.Control<Button>("RemoveRuleButton").IsEnabled);
        list.SelectedIndex = 0;
        view.Click("RemoveRuleButton");
        Assert.Equal(Visibility.Visible, view.Control<Border>("RemovalConfirmation").Visibility);
        Assert.Single(view.Store.Load().Rules);
        view.Click("KeepRuleButton");
        Assert.Single(view.Store.Load().Rules);
        Assert.Equal(Visibility.Collapsed, view.Control<Border>("RemovalConfirmation").Visibility);
        view.Click("RemoveRuleButton");
        view.Click("ConfirmRemoveRuleButton");
        Assert.Empty(view.Store.Load().Rules);
        Assert.Empty(list.Items);
        Assert.Equal(148, RuleCatalog.Load().Count);
        view.Click("CloseManagerButton");
    });

    [Fact(DisplayName = "Beschädigte lokale Datei blockiert Einordnung und Verwaltung ohne Datenverlust")]
    public void BeschaedigteDateiOhneDatenverlust() => WpfHost.Run(() =>
    {
        using var view = new Ansicht();
        view.SaveRule();
        File.WriteAllText(view.Store.FilePath, "defekte synthetische Datei");
        view.Analyze("Gays for Palestine");
        Assert.Equal("BEREIT", view.Text("DecisionLabel"));
        Assert.Contains("ungültige Daten", view.Text("StatusText"));
        Assert.Equal("defekte synthetische Datei", File.ReadAllText(view.Store.FilePath));
        view.Click("ManageButton");
        Assert.Empty(view.Control<ListBox>("KnowledgeList").Items);
        Assert.False(view.Control<Button>("RemoveRuleButton").IsEnabled);
        Assert.Contains("ungültige Daten", view.Text("ManagerStatus"));
        view.Click("CloseManagerButton");
    });
}

/// <summary>Stufe 3, Einheit autostart: Auswahl des Anmeldestarts durch die MSI, ohne echte Aufgaben zu verändern.</summary>
[Trait(Kategorie.Name, Kategorie.Autostart)]
public sealed class AutostartTests
{
    [Fact(DisplayName = "Anmeldestart-Auswahl des Setups übernimmt nur vorhandene Aufgaben und dasselbe Konto")]
    public void AuswahlDesAnmeldestarts()
    {
        Assert.Equal(AutostartTask.Mode.On, AutostartTask.ParseMode("on"));
        Assert.Equal(AutostartTask.Mode.Off, AutostartTask.ParseMode("off"));
        Assert.Equal(AutostartTask.Mode.Keep, AutostartTask.ParseMode("keep"));
        Assert.ThrowsAny<ArgumentException>(() => AutostartTask.ParseMode("ja"));
        Assert.Null(AutostartTask.SelectUser(AutostartTask.Mode.Keep, null, @"PC\Neu"));
        Assert.Equal(@"PC\Alt", AutostartTask.SelectUser(AutostartTask.Mode.Keep, @"PC\Alt", @"PC\Neu"));
        Assert.Equal(@"PC\Neu", AutostartTask.SelectUser(AutostartTask.Mode.Keep, "", @"PC\Neu"));
        Assert.Equal(@"PC\Neu", AutostartTask.SelectUser(AutostartTask.Mode.On, @"PC\Alt", @"PC\Neu"));
        Assert.Null(AutostartTask.SelectUser(AutostartTask.Mode.Off, @"PC\Alt", @"PC\Neu"));
        Assert.Contains("AntiExtremismusTool (AET)", AutostartTask.LegacyNames);
    }
}
