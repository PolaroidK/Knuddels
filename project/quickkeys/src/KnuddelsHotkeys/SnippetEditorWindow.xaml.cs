using System.Windows;
using KnuddelsHotkeys.Core;

namespace KnuddelsHotkeys;

public partial class SnippetEditorWindow : Window
{
    private readonly Snippet _original;

    public SnippetEditorWindow(Snippet snippet)
    {
        InitializeComponent();
        _original = snippet;
        LabelTextBox.Text = snippet.Label;
        SnippetTextBox.Text = snippet.Text;
        ModifiersTextBox.Text = HotkeyNotation.FormatModifiers(snippet.Modifiers);
        VirtualKeyTextBox.Text = snippet.VirtualKey is >= (uint)'0' and <= (uint)'9' or >= 0x41 and <= 0x5A
            ? ((char)snippet.VirtualKey).ToString()
            : $"0x{snippet.VirtualKey:X2}";
        EnterCheckBox.IsChecked = snippet.SendEnter;
        if (snippet.FixedId is not null)
        {
            HotkeyGrid.Visibility = Visibility.Collapsed;
        }
    }

    public Snippet? Result { get; private set; }

    private void Accept_Click(object sender, RoutedEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(LabelTextBox.Text) || string.IsNullOrWhiteSpace(SnippetTextBox.Text))
        {
            ErrorTextBlock.Text = "Bezeichnung und Text dürfen nicht leer sein.";
            return;
        }
        if (_original.FixedId is not null)
        {
            Result = _original with
            {
                Label = LabelTextBox.Text.Trim(),
                Text = SnippetTextBox.Text,
                SendEnter = EnterCheckBox.IsChecked == true,
            };
            DialogResult = true;
            return;
        }
        if (!HotkeyNotation.TryParseModifiers(ModifiersTextBox.Text, out var modifiers) ||
            !HotkeyNotation.TryParseVirtualKey(VirtualKeyTextBox.Text, out var virtualKey))
        {
            ErrorTextBlock.Text = "Ungültige Tastenkombination. Beispiel: Alt und B oder 0xBC.";
            return;
        }
        Result = _original with
        {
            Label = LabelTextBox.Text.Trim(),
            Text = SnippetTextBox.Text,
            Modifiers = modifiers,
            VirtualKey = virtualKey,
            SendEnter = EnterCheckBox.IsChecked == true,
        };
        DialogResult = true;
    }
}
