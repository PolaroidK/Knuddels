using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using KCodeStudio.Tests;

namespace KCodeStudio.UiTests;

/// <summary>
/// Das echte, nie angezeigte Hauptfenster mit Zugriff auf Editor, Zielauswahl und Menüs, wie sie die Bedienung nutzt.
/// Muss auf dem WPF-Testthread erzeugt und benutzt werden.
/// </summary>
internal sealed class Editorfenster : IDisposable
{
    private const BindingFlags PrivateInstance = BindingFlags.NonPublic | BindingFlags.Instance;
    private const BindingFlags PrivateStatic = BindingFlags.NonPublic | BindingFlags.Static;

    public Editorfenster()
    {
        Window = new MainWindow();
        Selector = Field<ComboBox>("_targetSelector");
        Editor = Field<RichTextBox>("_editor");
        SizeMenus = Field<List<(MenuItem Item, bool ReplaceMatching)>>("_fontSizeMenus");
        FormatItems = Field<List<(MenuItem Item, string Feature)>>("_formatItems");
        // Rückgängig und Wiederherstellen setzen die angewandte Vorlage des Editors voraus, wie im angezeigten Fenster.
        Editor.ApplyTemplate();
    }

    public MainWindow Window { get; }
    public ComboBox Selector { get; }
    public RichTextBox Editor { get; }
    public List<(MenuItem Item, bool ReplaceMatching)> SizeMenus { get; }
    public List<(MenuItem Item, string Feature)> FormatItems { get; }

    public TargetProfile Target
    {
        get => (TargetProfile)Selector.SelectedItem;
        set => Selector.SelectedItem = value;
    }

    public string Output() => KCodeSerializer.Serialize(Editor.Document, Target);

    public void Import(string kcode) => Invoke("InsertFormattedKCode", kcode);

    public T Field<T>(string name) => (T)typeof(MainWindow).GetField(name, PrivateInstance)!.GetValue(Window)!;

    public object? Invoke(string method, params object[] arguments) =>
        typeof(MainWindow).GetMethod(method, PrivateInstance)!.Invoke(Window, arguments);

    /// <summary>Klickt einen Eintrag des Editor-Kontextmenüs über seinen Pfad und verlangt, dass er verfügbar ist.</summary>
    public void Click(params string[] path)
    {
        ItemsControl item = Editor.ContextMenu;
        foreach (var label in path)
            item = item.Items.OfType<MenuItem>().Single(child => (string)child.Header == label);
        var menu = (MenuItem)item;
        KCode.Equal(true, menu.IsEnabled, $"{Target.Name}: {path[^1]} verfügbar");
        menu.RaiseEvent(new RoutedEventArgs(MenuItem.ClickEvent));
    }

    /// <summary>Erzeugt die Vorschau des aktuellen Editors für ein Ziel wie die Anwendung.</summary>
    public FlowDocument Preview(TargetProfile target) => Preview(Editor.Document, target);

    public static FlowDocument Preview(FlowDocument document, TargetProfile target)
    {
        var preview = CloneDocument(document, target);
        typeof(MainWindow).GetMethod("ApplyPreviewFormatting", PrivateStatic)!.Invoke(null, [preview, target]);
        return preview;
    }

    public static FlowDocument CloneDocument(FlowDocument document, TargetProfile target) =>
        (FlowDocument)typeof(MainWindow).GetMethod("CloneDocument", PrivateStatic)!.Invoke(null, [document, target])!;

    public static T StaticField<T>(string name) => (T)typeof(MainWindow).GetField(name, PrivateStatic)!.GetValue(null)!;

    public void Dispose() => Window.Close();
}
