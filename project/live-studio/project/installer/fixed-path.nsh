; Fester Installationsort für die x64-Auslieferung. Benutzerprofile bleiben erhalten.
!macro customInit
  StrCpy $INSTDIR "$PROGRAMFILES64\MischWerk"
!macroend

; Ein Update behält vorhandene Verknüpfungen; deren AppUserModelID folgt der appId.
!macro customInstall
  ${if} ${FileExists} "$newStartMenuLink"
    WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
  ${endIf}
  ${if} ${FileExists} "$newDesktopLink"
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
  ${endIf}
  ClearErrors
!macroend
