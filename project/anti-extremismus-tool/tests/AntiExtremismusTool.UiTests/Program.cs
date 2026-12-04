using System.IO;
using System.Security.Cryptography;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Threading;
using AntiExtremismusTool;
using AntiExtremismusTool.Core;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var app=new App();app.InitializeComponent();app.ShutdownMode=ShutdownMode.OnExplicitShutdown;
        SynchronizationContext.SetSynchronizationContext(new DispatcherSynchronizationContext(Dispatcher.CurrentDispatcher));
        if(args.Length==2 && args[0]=="--screenshot-output")return ScreenshotCapture.Run(app,args[1]);
        if(args.Length!=0)throw new ArgumentException("Unbekannte Prüfargumente.");
        var parent=Path.Combine(Aet.Testing.TestPaths.BuildRoot,"ui-component-tests");
        var directory=Path.Combine(parent,Guid.NewGuid().ToString("N"));
        var store=new KnowledgeStore(directory);
        var window=new MainWindow(store,useTray:false,useHotkey:false,hidden:false);
        var content=(FrameworkElement)window.Content;
        content.Measure(new Size(1230,900));content.Arrange(new Rect(0,0,1230,900));content.UpdateLayout();
        T Control<T>(string name) where T:class => window.FindName(name) as T ?? throw new Exception("Bedienelement fehlt: "+name);
        void Click(string name)=>Control<Button>(name).RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        void Assert(bool condition,string message="Erwartung nicht erfüllt"){if(!condition)throw new Exception(message);}
        string Text(string name)=>Control<TextBlock>(name).Text;
        var passed=0;var failed=0;
        void Test(string name,Action run)
        {
            try {run();passed++;Console.WriteLine("BESTANDEN "+name);}
            catch(Exception error){failed++;Console.Error.WriteLine("FEHLER "+name+": "+error.Message);}
        }
        void Analyze(string text)
        {
            Control<TextBox>("Input").Text=text;Click("AnalyzeButton");
            WaitFor(()=>Control<Button>("AnalyzeButton").IsEnabled);
        }
        void FillRule(string trigger="Bedienmarker")
        {
            Control<TextBox>("RuleTrigger").Text=trigger;Control<TextBox>("RuleTitle").Text="Synthetische Bedienregel";
            Control<TextBox>("RuleTerm").Text="Bedientest";Control<TextBox>("RuleGuide").Text="Nur ein synthetischer Prüffall.";
        }
        try
        {
            Test("Echte WPF-Ansicht lädt Logo, Ressourcen und alle Eingaben",()=>{
                Assert(!window.IsVisible && Control<TextBox>("Input").MaxLength==AnalysisEngine.MaxInputLength && Control<RichTextBox>("Details").IsReadOnly);
                Assert(!Directory.Exists(directory));
            });
            Test("Abgrenzung wird vollständig in der echten Ansicht dargestellt",()=>{
                Analyze("Gays for Palestine");Assert(Text("DecisionLabel")=="NEIN" && Text("TermsText").Contains("Politische"));
                Assert(new TextRange(Control<RichTextBox>("Details").Document.ContentStart,Control<RichTextBox>("Details").Document.ContentEnd).Text.Contains("Fallwissen"));
            });
            Test("Klare Einordnung und Fachbegriff werden dargestellt",()=>{Analyze("Ausländer raus");Assert(Text("DecisionLabel")=="JA" && Text("TermsText")!="—");});
            Test("Berichtskontext erhält sichtbare Kontextsignale",()=>{Analyze("Er sagt: Ausländer raus");Assert(Text("DecisionLabel")=="PRÜFEN");});
            Test("Geänderter Chattext verwirft das alte Ergebnis",()=>{Control<TextBox>("Input").Text="Neuer Text";Assert(Text("DecisionLabel")=="BEREIT" && Text("TermsText")=="—");});
            Test("Leeren entfernt Text und Ergebnis",()=>{Click("ClearButton");Assert(Control<TextBox>("Input").Text.Length==0 && Text("DecisionLabel")=="BEREIT");});
            Test("Leere Eingabe erzeugt keine Einordnung und keine Wissensdatei",()=>{Analyze("");Assert(Text("DecisionLabel")=="BEREIT" && Text("StatusText").Contains("zuerst") && !File.Exists(store.FilePath));});
            Test("Wissenseditor sperrt die Hauptansicht und hat eine neutrale Voreinstellung",()=>{
                Click("AddButton");Assert(Control<Border>("EditorOverlay").Visibility==Visibility.Visible && !Control<Grid>("Workspace").IsEnabled);
                Assert(Control<ComboBox>("RuleLevel").SelectedIndex==1 && Control<CheckBox>("LiteralTrigger").IsChecked==true);
            });
            Test("Unvollständige Wissensregel bleibt im Editor und wird nicht gespeichert",()=>{
                Click("SaveRuleButton");Assert(Text("EditorStatus").Contains("erforderlich") && !File.Exists(store.FilePath));
            });
            Test("Abbrechen erhält Wissensdatei und Hauptansicht",()=>{Click("CancelEditorButton");Assert(!File.Exists(store.FilePath) && Control<Grid>("Workspace").IsEnabled);});
            Test("Neue Regel wird über den echten Speichern-Handler lokal übernommen",()=>{
                Click("AddButton");FillRule();Control<ComboBox>("RuleLevel").SelectedIndex=2;Click("SaveRuleButton");
                Assert(store.Load().Rules.Single().Level=="Abgrenzung" && Control<Grid>("Workspace").IsEnabled);
            });
            Test("Eigene gespeicherte Regel wirkt im nächsten Prüflauf",()=>{Analyze("Bedienmarker");Assert(Text("DecisionLabel")=="NEIN" && Text("TermsText").Contains("Bedientest"));});
            Test("Ungültiger regulärer Ausdruck bleibt mit Erklärung im Editor",()=>{
                var before=File.ReadAllBytes(store.FilePath);Click("AddButton");FillRule("[");Control<CheckBox>("LiteralTrigger").IsChecked=false;Click("SaveRuleButton");
                Assert(Text("EditorStatus").Contains("Ungültiger") && before.SequenceEqual(File.ReadAllBytes(store.FilePath)));Click("CancelEditorButton");
            });
            Test("Verwaltung lädt nur eigene Regeln",()=>{Click("ManageButton");Assert(Control<ListBox>("KnowledgeList").Items.Count==1 && !Control<Button>("RemoveRuleButton").IsEnabled);});
            Test("Entfernen fordert eine eigene Bestätigung",()=>{
                Control<ListBox>("KnowledgeList").SelectedIndex=0;Click("RemoveRuleButton");Assert(Control<Border>("RemovalConfirmation").Visibility==Visibility.Visible && store.Load().Rules.Count==1);
            });
            Test("Behalten bricht das Entfernen ab",()=>{Click("KeepRuleButton");Assert(store.Load().Rules.Count==1 && Control<Border>("RemovalConfirmation").Visibility==Visibility.Collapsed);});
            Test("Bestätigtes Entfernen lässt den Basiskatalog bestehen",()=>{
                Click("RemoveRuleButton");Click("ConfirmRemoveRuleButton");Assert(store.Load().Rules.Count==0 && Control<ListBox>("KnowledgeList").Items.Count==0 && RuleCatalog.Load().Count==148);Click("CloseManagerButton");
            });
            Test("Beschädigte lokale Datei blockiert die Einordnung ohne Datenverlust",()=>{
                File.WriteAllText(store.FilePath,"defekte synthetische Datei");Analyze("Gays for Palestine");
                Assert(Text("DecisionLabel")=="BEREIT" && Text("StatusText").Contains("ungültige Daten") && File.ReadAllText(store.FilePath)=="defekte synthetische Datei");
            });
            Test("Beschädigtes Wissen wird nicht als leere bearbeitbare Sammlung ausgegeben",()=>{
                Click("ManageButton");Assert(Control<ListBox>("KnowledgeList").Items.Count==0 && !Control<Button>("RemoveRuleButton").IsEnabled && Text("ManagerStatus").Contains("ungültige Daten"));Click("CloseManagerButton");
            });
            Test("Anmeldestart-Auswahl des Setups übernimmt nur vorhandene Aufgaben und dasselbe Konto",()=>{
                Assert(AutostartTask.ParseMode("on")==AutostartTask.Mode.On && AutostartTask.ParseMode("off")==AutostartTask.Mode.Off && AutostartTask.ParseMode("keep")==AutostartTask.Mode.Keep);
                var rejected=false;try{AutostartTask.ParseMode("ja");}catch(ArgumentException){rejected=true;}Assert(rejected);
                Assert(AutostartTask.SelectUser(AutostartTask.Mode.Keep,null,@"PC\Neu") is null);
                Assert(AutostartTask.SelectUser(AutostartTask.Mode.Keep,@"PC\Alt",@"PC\Neu")==@"PC\Alt");
                Assert(AutostartTask.SelectUser(AutostartTask.Mode.Keep,"",@"PC\Neu")==@"PC\Neu");
                Assert(AutostartTask.SelectUser(AutostartTask.Mode.On,@"PC\Alt",@"PC\Neu")==@"PC\Neu");
                Assert(AutostartTask.SelectUser(AutostartTask.Mode.Off,@"PC\Alt",@"PC\Neu") is null);
                Assert(AutostartTask.LegacyNames.Contains("AntiExtremismusTool (AET)"));
            });
            Console.WriteLine($"{passed}/{passed+failed} WPF-Komponententests bestanden. Kein Fenster gezeigt, kein Hotkey oder Autostart geändert.");
        }
        finally
        {
            window.Close();app.Shutdown();
            if(!Path.GetFullPath(directory).StartsWith(parent+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Ungültiger Testpfad.");
            if(Directory.Exists(directory))Aet.Testing.TestCleanup.Delete(directory,parent);
        }
        return failed==0?0:1;
    }
    private static void WaitFor(Func<bool> done)
    {
        var frame=new DispatcherFrame();var started=DateTime.UtcNow;
        var timer=new DispatcherTimer(DispatcherPriority.Background){Interval=TimeSpan.FromMilliseconds(10)};
        timer.Tick+=(_,_)=>{if(done()||DateTime.UtcNow-started>TimeSpan.FromSeconds(15))frame.Continue=false;};
        timer.Start();Dispatcher.PushFrame(frame);timer.Stop();
        if(!done())throw new TimeoutException("Die UI-Prüfung wurde nicht rechtzeitig abgeschlossen.");
    }
}
