; Custom NSIS hooks, included by electron-builder (package.json: build.nsis.include).
;
; Fixes "Failed to uninstall old application files ... : 2" when updating. The uninstaller of the
; installed version returns 2 when it cannot move a file: either the file is in use, or its path is
; too long once moved under %TEMP%. That uninstaller is already on the customer's computer, so the
; new installer has to cope with it.

!include "getProcessInfo.nsh"
Var pid

; Ends every process that runs from DIR. electron-builder's own check misses a single leftover process.
!macro pharmaStopProcesses DIR
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -C "Get-CimInstance -ClassName Win32_Process | ? {$$_.Path -and $$_.Path.StartsWith('${DIR}\', 'CurrentCultureIgnoreCase') -and $$_.Name -notlike 'Uninstall*'} | % { Stop-Process -Id $$_.ProcessId -Force }"`
  Pop $R9
!macroend

!macro customCheckAppRunning
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING
  ; The user has agreed to close the app by now, or only leftovers remain.
  !insertmacro pharmaStopProcesses "$INSTDIR"
  Sleep 500
!macroend

; Runs after the old uninstaller. $R0 is its exit code. Customer data is in %APPDATA% and is not touched.
!macro pharmaRecoverUninstall ROOT_KEY
  IfErrors 0 +3
  DetailPrint "Uninstall was not successful. Not able to launch uninstaller!"
  Return

  ${if} $R0 != 0
    !insertmacro readReg $R8 "${ROOT_KEY}" "${INSTALL_REGISTRY_KEY}" InstallLocation
    ${if} $R8 == ""
      StrCpy $R8 $INSTDIR
    ${endif}

    ${if} ${FileExists} "$R8\${APP_EXECUTABLE_FILENAME}"
      !insertmacro pharmaStopProcesses "$R8"
      Sleep 1000

      ; Renaming the whole folder either works completely or changes nothing, so a failure
      ; leaves the old version usable. This process must not hold the folder open itself.
      SetOutPath $TEMP
      nsExec::Exec `"$SYSDIR\cmd.exe" /C rd /s /q "\\?\$R8.pharmacare-old"`
      Pop $R9
      ClearErrors
      Rename "$R8" "$R8.pharmacare-old"
      ${if} ${Errors}
        MessageBox MB_OK|MB_ICONEXCLAMATION "PharmaCare could not be updated because Windows is still using its files.$\r$\n$\r$\nRestart the computer, do not open PharmaCare, and run this installer again. The installed version and your data have not been changed." /SD IDOK
        SetErrorLevel 2
        Quit
      ${endif}
      ; rd with \\?\ also removes paths longer than 260 characters.
      nsExec::Exec `"$SYSDIR\cmd.exe" /C rd /s /q "\\?\$R8.pharmacare-old"`
      Pop $R9
    ${endif}
    ClearErrors
  ${endif}
!macroend

!macro customUnInstallCheck
  !insertmacro pharmaRecoverUninstall SHELL_CONTEXT
!macroend

!macro customUnInstallCheckCurrentUser
  !insertmacro pharmaRecoverUninstall HKEY_CURRENT_USER
!macroend
