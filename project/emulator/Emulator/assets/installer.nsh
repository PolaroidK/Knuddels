; Sichtbare Versionen haben zwei Bestandteile; die Paketversion bleibt npm-kompatibel.
!searchparse "${VERSION}" "" EMULATOR_VERSION_MAJOR "." EMULATOR_VERSION_MINOR "."
!undef VERSION
!define VERSION "${EMULATOR_VERSION_MAJOR}.${EMULATOR_VERSION_MINOR}"

; electron-builder creates shortcuts with the application's executable as
; their icon source.  Explorer can keep Electron's old default icon cached
; for that executable after an update.  Point both shortcuts directly to our
; immutable application icon instead.
!macro customInstall
  CreateShortCut "$newDesktopLink" "$appExe" "" "$INSTDIR\resources\app\assets\emulator-icon.ico" 0 "" "" "${APP_DESCRIPTION}"
  ClearErrors
  WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"

  CreateShortCut "$newStartMenuLink" "$appExe" "" "$INSTDIR\resources\app\assets\emulator-icon.ico" 0 "" "" "${APP_DESCRIPTION}"
  ClearErrors
  WinShell::SetLnkAUMI "$newStartMenuLink" "${APP_ID}"
  System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
!macroend
