using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace Aufbereitung;

internal static class FileIdentity
{
    [StructLayout(LayoutKind.Sequential)]
    struct Information
    {
        public uint Attributes;
        public System.Runtime.InteropServices.ComTypes.FILETIME Creation, Access, Write;
        public uint Volume, SizeHigh, SizeLow, Links, IndexHigh, IndexLow;
    }
    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    static extern bool GetFileInformationByHandle(SafeFileHandle handle, out Information info);
    internal static (uint Volume, uint High, uint Low) Get(FileStream stream)
    {
        if (!GetFileInformationByHandle(stream.SafeFileHandle, out var info))
            throw new IOException("Die Dateiidentität konnte nicht geprüft werden.", new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()));
        return (info.Volume, info.IndexHigh, info.IndexLow);
    }
    internal static bool Same(string path, (uint Volume, uint High, uint Low) expected)
    {
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
        return Get(stream) == expected;
    }
}
