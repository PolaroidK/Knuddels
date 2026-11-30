namespace MyChannelDeploy.Core;

public enum PlannedOperation
{
    Upload,
    CreateDirectory,
    DeleteFile,
    DeleteDirectory,
}

public sealed record PlannedAction(PlannedOperation Operation, string RelativePath, string? LocalFile = null);
