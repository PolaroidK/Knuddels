namespace MischWerk.Verwaltung.Core.Models;

public sealed record EditorialProfile(string Id, string Nick)
{
    public override string ToString() => Nick;
}
public sealed record EditorialBinding(string? ProfileId, long Revision, string Nick, IReadOnlyList<EditorialProfile> Profiles);
