namespace MischWerk.Musikredaktion.Models;

public enum UserRole
{
    Requester,
    Editor,
    Member
}

public sealed record UserProfile(string UserId, UserRole Role)
{
    public static bool TryParseRole(string? roleName, out UserRole role)
    {
        role = roleName switch
        {
            "requester" => UserRole.Requester,
            "editor" => UserRole.Editor,
            _ => UserRole.Member
        };

        return !string.IsNullOrWhiteSpace(roleName);
    }

    public static string ToFirestoreRole(UserRole role) => role switch
    {
        UserRole.Requester => "requester",
        UserRole.Editor => "editor",
        UserRole.Member => "member",
        _ => throw new ArgumentOutOfRangeException(nameof(role), role, null)
    };
}
