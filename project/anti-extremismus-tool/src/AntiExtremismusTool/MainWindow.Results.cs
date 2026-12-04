using System.Windows;
using System.Windows.Documents;
using System.Windows.Media;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool;

public partial class MainWindow
{
    private Brush Brush(string key) => (Brush)FindResource(key);
    private FlowDocument Document(string text) => new(new Paragraph(new Run(text))) { PagePadding = new Thickness(0), FontFamily = FontFamily, FontSize = 14, Foreground = Brush("Ink") };
    private FlowDocument Render(AnalysisResult result)
    {
        if (result.Matches.Count == 0) return Document(result.Details);
        var document = Document(""); document.Blocks.Clear();
        foreach (var match in result.Matches)
        {
            var section = new Paragraph { Margin = new Thickness(0,0,0,16) };
            section.Inlines.Add(new Run(match.Rule.Level + ": " + match.Rule.Display) { FontWeight = FontWeights.SemiBold, Foreground = Brush(match.Rule.Level == "Klar" ? "ClearState" : match.Rule.Level == "Kontext" ? "ContextState" : "BoundaryState") });
            section.Inlines.Add(new Run("\nTreffer: " + string.Join(", ", match.Hits) + "\n" + match.Rule.Guide));
            if (match.Flags.Count > 0) section.Inlines.Add(new Run("\nKontextsignal: " + string.Join("; ",match.Flags)) { Foreground = Brush("ContextState") });
            if (!string.IsNullOrEmpty(match.Rule.Stage)) section.Inlines.Add(new Run("\nKatalogstufe: " + match.Rule.Stage) { Foreground = Brush("BoundaryState") });
            document.Blocks.Add(section);
        }
        return document;
    }
}
