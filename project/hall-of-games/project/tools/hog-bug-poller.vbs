' Startet den lokalen HOG-Bug-Empfänger ohne sichtbares Konsolenfenster.
Option Explicit

Dim shell, fileSystem, toolsFolder, poller, output, command
Set shell = CreateObject("WScript.Shell")
Set fileSystem = CreateObject("Scripting.FileSystemObject")
toolsFolder = fileSystem.GetParentFolderName(WScript.ScriptFullName)
poller = fileSystem.BuildPath(toolsFolder, "hog-bug-poller.js")
output = shell.ExpandEnvironmentStrings("%USERPROFILE%") & "\Desktop\Hall of Games Bug-Meldungen"
command = Chr(34) & "C:\Program Files\nodejs\node.exe" & Chr(34) & " " & Chr(34) & poller & Chr(34) & " " & Chr(34) & output & Chr(34)
shell.Run command, 0, False
