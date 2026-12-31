Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!include MUI2.nsh
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Maqueta"
Name "Maqueta"
OutFile "..\release\Maqueta Instalador.exe"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Maqueta"
BrandingText " "
VIProductVersion "1.6.0.0"
VIAddVersionKey "ProductName" "Maqueta"
VIAddVersionKey "FileDescription" "Instalador de Maqueta"
VIAddVersionKey "FileVersion" "1.6.0"
VIAddVersionKey "LegalCopyright" "Maqueta"
!define MUI_ICON "..\release\icon.ico"
!define MUI_UNICON "..\release\icon.ico"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Spanish"
AutoCloseWindow true
ShowInstDetails nevershow

Section
  SetShellVarContext current
  ; si está abierta, el .exe no se puede reemplazar: se pide cerrarla
  ; desde la 1.3 la app sabe cerrarse sola (guarda todo antes)
  ReadRegDWORD $0 HKCU "${UN}" "SabeSalir"
  StrCmp $0 "1" 0 otra
    ExecWait '"$INSTDIR\Maqueta.exe" --salir'
    Sleep 2500
  otra:
  ClearErrors
  Delete "$INSTDIR\Maqueta.exe"
  IfErrors 0 libre
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "Cierra Maqueta para actualizar. Si no ves la ventana, está junto al reloj.$\n$\nTu biblioteca se conserva." IDRETRY otra
    Abort
  libre:
  SetOutPath "$INSTDIR"
  File /r "..\release\win-unpacked\*.*"
  File "..\release\icon.ico"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateShortCut "$DESKTOP\Maqueta.lnk" "$INSTDIR\Maqueta.exe" "" "$INSTDIR\icon.ico"
  CreateShortCut "$SMPROGRAMS\Maqueta.lnk" "$INSTDIR\Maqueta.exe" "" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UN}" "DisplayName" "Maqueta"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "1.6.0"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${UN}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
  WriteRegDWORD HKCU "${UN}" "SabeSalir" 1
  Exec '"$INSTDIR\Maqueta.exe"'
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  IfFileExists "$INSTDIR\Maqueta.exe" 0 fin
  ExecWait '"$INSTDIR\Maqueta.exe" --salir'
  Sleep 2500
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Maqueta"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "Maqueta"
  Delete "$DESKTOP\Maqueta.lnk"
  Delete "$SMPROGRAMS\Maqueta.lnk"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UN}"
  fin:
SectionEnd
