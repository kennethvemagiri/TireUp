Set WshShell = CreateObject("WScript.Shell")
Set fso     = CreateObject("Scripting.FileSystemObject")
scriptDir   = fso.GetParentFolderName(WScript.ScriptFullName)

' ── Kill anything already on port 8000 ────────────────────────────────────────
WshShell.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -ano ^| findstr "":8000 ""') do taskkill /PID %a /F >nul 2>&1", 1, True

' ── Start backend (serves frontend too) ───────────────────────────────────────
WshShell.Run "cmd /k ""cd /d " & Chr(34) & scriptDir & "\backend" & Chr(34) & " && python -m uvicorn main:app --port 8000""", 2, False

' ── Wait until port 8000 is listening (max 60s) ───────────────────────────────
Dim waited : waited = 0
Do
    WScript.Sleep 2000
    waited = waited + 2
    result = WshShell.Run("cmd /c netstat -ano | findstr "":8000 "" | findstr ""LISTENING"" >nul 2>&1", 0, True)
    If result = 0 Then Exit Do
    If waited >= 60 Then
        MsgBox "TierUp is taking longer than expected." & Chr(13) & Chr(10) & _
               "Check the taskbar window for errors, then open:" & Chr(13) & Chr(10) & _
               "http://localhost:8000", 48, "TierUp AI"
        Exit Do
    End If
Loop

WScript.Sleep 1000
WshShell.Run "http://localhost:8000"
