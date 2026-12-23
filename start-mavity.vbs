Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
rootDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.Run "cmd.exe /c """ & rootDir & "\start-mavity.bat""", 0, False
