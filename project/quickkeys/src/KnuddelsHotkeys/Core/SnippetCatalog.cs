namespace KnuddelsHotkeys.Core;

/// <summary>Keeps fixed hotkeys immutable and custom hotkeys unambiguous.</summary>
public sealed class SnippetCatalog(IEnumerable<Snippet> snippets)
{
    private readonly List<Snippet> _snippets = snippets.ToList();

    public IReadOnlyList<Snippet> Items => _snippets;

    public bool TryAdd(Snippet snippet, out string error)
    {
        if (!ValidateCustom(snippet, out error))
        {
            return false;
        }
        if (_snippets.Any(item => SameHotkey(item, snippet)))
        {
            error = "Diese Tastenkombination ist bereits belegt.";
            return false;
        }
        _snippets.Add(Normalize(snippet));
        return true;
    }

    public bool TryUpdate(Snippet original, Snippet changed, out string error)
    {
        var index = _snippets.FindIndex(item => item == original);
        if (index < 0)
        {
            error = "Der Textbaustein wurde zwischenzeitlich geändert.";
            return false;
        }
        if (original.FixedId is not null)
        {
            if (string.IsNullOrWhiteSpace(changed.Label) || string.IsNullOrWhiteSpace(changed.Text))
            {
                error = "Bezeichnung und Text dürfen nicht leer sein.";
                return false;
            }
            _snippets[index] = original with
            {
                Label = changed.Label.Trim(),
                Text = changed.Text,
                SendEnter = changed.SendEnter,
            };
            error = string.Empty;
            return true;
        }
        if (!ValidateCustom(changed, out error))
        {
            return false;
        }
        if (_snippets.Where((_, itemIndex) => itemIndex != index).Any(item => SameHotkey(item, changed)))
        {
            error = "Diese Tastenkombination ist bereits belegt.";
            return false;
        }
        _snippets[index] = Normalize(changed);
        return true;
    }

    public bool TryRemove(Snippet snippet, out string error)
    {
        if (snippet.FixedId is not null)
        {
            error = "Feste Textbausteine können nicht gelöscht werden.";
            return false;
        }
        if (!_snippets.Remove(snippet))
        {
            error = "Der Textbaustein wurde zwischenzeitlich geändert.";
            return false;
        }
        error = string.Empty;
        return true;
    }

    public bool TrySetFixedModifier(uint modifier, out string error)
    {
        if (modifier is not (HotkeyNotation.Alt or HotkeyNotation.Control or HotkeyNotation.Shift or HotkeyNotation.Windows))
        {
            error = "Bitte einen einzelnen Modifier auswählen.";
            return false;
        }
        var fixedKeys = _snippets.Where(snippet => snippet.FixedId is not null)
            .Select(snippet => snippet.VirtualKey).ToHashSet();
        if (_snippets.Any(snippet => snippet.FixedId is null && fixedKeys.Contains(snippet.VirtualKey) && snippet.Modifiers == modifier))
        {
            error = "Ein eigener Textbaustein belegt bereits einen festen QuickKey.";
            return false;
        }
        for (var index = 0; index < _snippets.Count; index++)
        {
            if (_snippets[index].FixedId is not null)
            {
                _snippets[index] = _snippets[index] with { Modifiers = modifier };
            }
        }
        error = string.Empty;
        return true;
    }

    private static bool ValidateCustom(Snippet snippet, out string error)
    {
        if (snippet.FixedId is not null || string.IsNullOrWhiteSpace(snippet.Label) ||
            string.IsNullOrWhiteSpace(snippet.Text))
        {
            error = "Bezeichnung und Text dürfen nicht leer sein.";
            return false;
        }
        if (snippet.Modifiers == 0 || snippet.VirtualKey is 0 or > 0xFE)
        {
            error = "Bitte eine gültige Tastenkombination wählen.";
            return false;
        }
        error = string.Empty;
        return true;
    }

    private static Snippet Normalize(Snippet snippet) => snippet with
    {
        Label = snippet.Label.Trim(),
        Text = snippet.Text,
        FixedId = null,
    };

    private static bool SameHotkey(Snippet left, Snippet right) =>
        left.Modifiers == right.Modifiers && left.VirtualKey == right.VirtualKey;
}
