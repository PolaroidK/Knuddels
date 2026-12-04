using System.IO;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Media;
using System.Windows.Threading;
using System.Windows.Media.Imaging;
using Microsoft.Win32;
using Forms = System.Windows.Forms;
using Button = System.Windows.Controls.Button;
using Brushes = System.Windows.Media.Brushes;
using CheckBox = System.Windows.Controls.CheckBox;
using Clipboard = System.Windows.Clipboard;
using Color = System.Windows.Media.Color;
using ComboBox = System.Windows.Controls.ComboBox;
using ContextMenu = System.Windows.Controls.ContextMenu;
using DataObject = System.Windows.DataObject;
using FontFamily = System.Windows.Media.FontFamily;
using HorizontalAlignment = System.Windows.HorizontalAlignment;
using MenuItem = System.Windows.Controls.MenuItem;
using Orientation = System.Windows.Controls.Orientation;
using RichTextBox = System.Windows.Controls.RichTextBox;
using SaveFileDialog = Microsoft.Win32.SaveFileDialog;
using Size = System.Windows.Size;
using TextBox = System.Windows.Controls.TextBox;

namespace KCodeStudio;

public sealed partial class MainWindow
{
    private void OnEditorPasting(object sender, DataObjectPastingEventArgs args)
    {
        var pastedText = args.DataObject.GetData(System.Windows.DataFormats.UnicodeText) as string
            ?? args.DataObject.GetData(System.Windows.DataFormats.Text) as string;
        if (_importKCodeToggle.IsChecked != true || string.IsNullOrEmpty(pastedText) || !KCodeSerializer.ContainsFormattedKCode(pastedText))
        {
            Dispatcher.BeginInvoke(() =>
            {
                NormalizeEditorAppearance();
                UpdateViews();
            });
            return;
        }

        args.CancelCommand();
        // Replacing a FlowDocument while the RichTextBox still processes its
        // paste command is re-entrant and can terminate the WPF process. Run
        // the import after the paste route has completed instead.
        Dispatcher.BeginInvoke(() => ImportPastedKCodeSafely(pastedText), DispatcherPriority.Input);
    }

    private void ImportPastedKCodeSafely(string kcode)
    {
        try
        {
            InsertFormattedKCode(kcode);
        }
        catch
        {
            // A pasted text must never be able to close the application. If a
            // future KCode construct is not importable, retain it as plain text.
            _editor.Selection.Text = kcode;
            NormalizeEditorAppearance();
            UpdateViews();
        }
    }

    private void InsertFormattedKCode(string kcode)
    {
        _importingKCode = true;
        try
        {
            var importedDocument = new FlowDocument
            {
                PagePadding = _editor.Document.PagePadding,
                FontFamily = new FontFamily("Segoe UI"),
                FontSize = 16
            };
            var currentAlignment = TextAlignment.Left;
            var paragraph = new Paragraph { TextAlignment = currentAlignment, Margin = new Thickness(0) };
            importedDocument.Blocks.Add(paragraph);

            var tokens = KCodeSerializer.ParseFormattedKCode(kcode, _targetSelector.SelectedItem as TargetProfile);
            for (var index = 0; index < tokens.Count; index++)
            {
                var token = tokens[index];
                if (token.Alignment is TextAlignment alignment)
                {
                    currentAlignment = alignment;
                    // Der Export schließt eine abweichende Ausrichtung am Textende mit LEFT ab.
                    if (paragraph.Inlines.Count == 0 && (alignment != TextAlignment.Left || index < tokens.Count - 1))
                        paragraph.TextAlignment = alignment;
                    continue;
                }

                if (token.IsLineBreak)
                {
                    paragraph = new Paragraph { TextAlignment = currentAlignment, Margin = new Thickness(0) };
                    importedDocument.Blocks.Add(paragraph);
                    continue;
                }

                if (string.IsNullOrEmpty(token.Text)) continue;
                var run = new KCodeRun(token.Text)
                {
                    Tag = token.RawKCode ?? (object)token.Format.ToTag(),
                    FontFamily = new FontFamily("Segoe UI"),
                    FontSize = 16,
                    Foreground = Brushes.Black,
                    FontWeight = FontWeights.Normal,
                    FontStyle = FontStyles.Normal
                };
                paragraph.Inlines.Add(token.RawKCode is null ? run : new RawKCodeSpan(run));
            }

            _editor.Document = importedDocument;
            _editor.Selection.Select(importedDocument.ContentEnd, importedDocument.ContentEnd);
        }
        finally { _importingKCode = false; }

        _editor.Focus();
        UpdateViews();
    }

}
