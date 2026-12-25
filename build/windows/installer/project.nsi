Unicode true

!define PRODUCT_EXECUTABLE "DataDesktop.exe"
!define UNINST_KEY_NAME "DataDesktop"
!define REQUEST_EXECUTION_LEVEL "user"
!include "wails_tools.nsh"
!include "LogicLib.nsh"

VIProductVersion "${INFO_PRODUCTVERSION}.0"
VIFileVersion    "${INFO_PRODUCTVERSION}.0"
VIAddVersionKey "CompanyName"     "${INFO_COMPANYNAME}"
VIAddVersionKey "FileDescription" "${INFO_PRODUCTNAME} Installer"
VIAddVersionKey "ProductVersion"  "${INFO_PRODUCTVERSION}"
VIAddVersionKey "FileVersion"     "${INFO_PRODUCTVERSION}"
VIAddVersionKey "LegalCopyright"  "${INFO_COPYRIGHT}"
VIAddVersionKey "ProductName"     "${INFO_PRODUCTNAME}"

ManifestDPIAware true

!include "MUI2.nsh"

!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
!define MUI_FINISHPAGE_NOAUTOCLOSE
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "This installs or updates ${INFO_PRODUCTNAME} to version ${INFO_PRODUCTVERSION}.$\r$\n$\r$\nYour database, files and settings are kept. A copy of the database is saved before anything changes.$\r$\n$\r$\nClose ${INFO_PRODUCTNAME} before continuing."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${PRODUCT_EXECUTABLE}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Name "${INFO_PRODUCTNAME}"
OutFile "..\..\bin\DataDesktop-Setup-${INFO_PRODUCTVERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\DataDesktop"
InstallDirRegKey HKCU "${UNINST_KEY}" "InstallLocation"
ShowInstDetails show

!define EXIT_APP_RUNNING 3
!define EXIT_BACKUP_FAILED 4
!define EXIT_FILES_FAILED 5
!define DATA_DIR "$APPDATA\DataDesktop"
!define SETTINGS_DIR "$APPDATA\${PRODUCT_EXECUTABLE}"

Var NewestSettings
Var NewestHigh
Var NewestLow

!macro FailInstall CODE MESSAGE
    MessageBox MB_OK|MB_ICONSTOP "${MESSAGE}" /SD IDOK
    SetErrorLevel ${CODE}
    Quit
!macroend

!macro DefineRequireClosed PREFIX
Function ${PREFIX}RequireClosed
    checkRunning:
    nsExec::ExecToStack `powershell.exe -NoProfile -NonInteractive -Command "if (Get-Process -Name 'DataDesktop*' -ErrorAction SilentlyContinue | Where-Object Name -NotLike '*Setup*') { exit 7 }"`
    Pop $0
    Pop $1
    ${If} $0 == 7
        MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${INFO_PRODUCTNAME} is still open. Close it, then choose Retry." /SD IDCANCEL IDRETRY checkRunning
        SetErrorLevel ${EXIT_APP_RUNNING}
        Quit
    ${EndIf}
FunctionEnd
!macroend
!insertmacro DefineRequireClosed ""
!insertmacro DefineRequireClosed "un."

Function BackupDatabase
    ${IfNot} ${FileExists} "${DATA_DIR}\DataDesktop.db"
        Return
    ${EndIf}
    ${GetTime} "" "L" $0 $1 $2 $3 $4 $5 $6
    StrCpy $7 "${DATA_DIR}\backups\DataDesktop-before-${INFO_PRODUCTVERSION}-$2$1$0-$4$5$6.db"
    CreateDirectory "${DATA_DIR}\backups"
    DetailPrint "Saving a copy of the database to $7"
    System::Call 'kernel32::CopyFileW(w "${DATA_DIR}\DataDesktop.db", w r7, i 1) i .r8'
    ${If} $8 = 0
        !insertmacro FailInstall ${EXIT_BACKUP_FAILED} "The database could not be backed up, so nothing was changed. Check free disk space, then run this installer again."
    ${EndIf}
    ${If} ${FileExists} "${DATA_DIR}\DataDesktop.db-journal"
        System::Call 'kernel32::CopyFileW(w "${DATA_DIR}\DataDesktop.db-journal", w "$7-journal", i 1) i .r8'
        ${If} $8 = 0
            !insertmacro FailInstall ${EXIT_BACKUP_FAILED} "The database could not be backed up, so nothing was changed. Check free disk space, then run this installer again."
        ${EndIf}
    ${EndIf}
FunctionEnd

Function CarryOverSettings
    ReadRegStr $0 HKCU "${UNINST_KEY}" "SettingsReady"
    ${If} $0 == "1"
        Return
    ${EndIf}

    StrCpy $NewestSettings ""
    StrCpy $NewestHigh 0
    StrCpy $NewestLow 0
    FindFirst $0 $1 "$APPDATA\DataDesktop*.exe"
    ${DoWhile} $1 != ""
        ${If} $1 != "DataDesktop-dev.exe"
        ${AndIf} ${FileExists} "$APPDATA\$1\EBWebView\Local State"
            GetFileTime "$APPDATA\$1\EBWebView\Local State" $2 $3
            ${If} $2 U> $NewestHigh
                StrCpy $NewestSettings $1
                StrCpy $NewestHigh $2
                StrCpy $NewestLow $3
            ${ElseIf} $2 = $NewestHigh
            ${AndIf} $3 U> $NewestLow
                StrCpy $NewestSettings $1
                StrCpy $NewestLow $3
            ${EndIf}
        ${EndIf}
        FindNext $0 $1
    ${Loop}
    FindClose $0

    ${If} $NewestSettings == ""
    ${OrIf} $NewestSettings == "${PRODUCT_EXECUTABLE}"
        Return
    ${EndIf}

    DetailPrint "Keeping settings from $NewestSettings"
    ClearErrors
    ${If} ${FileExists} "${SETTINGS_DIR}\*.*"
        ${GetTime} "" "L" $0 $1 $2 $3 $4 $5 $6
        Rename "${SETTINGS_DIR}" "$APPDATA\DataDesktop-settings-before-$2$1$0-$4$5$6"
    ${EndIf}
    ${IfNot} ${Errors}
        CreateDirectory "${SETTINGS_DIR}"
        CopyFiles /SILENT "$APPDATA\$NewestSettings\*.*" "${SETTINGS_DIR}"
    ${EndIf}
    ${If} ${Errors}
        !insertmacro FailInstall ${EXIT_FILES_FAILED} "Your existing settings could not be copied. Your database is unchanged. Restart Windows, then run this installer again."
    ${EndIf}
FunctionEnd

Function .onInit
    !insertmacro wails.checkArchitecture
FunctionEnd

Section
    !insertmacro wails.setShellContext
    Call RequireClosed
    Call BackupDatabase
    Call CarryOverSettings

    !insertmacro wails.webview2runtime

    SetOutPath $INSTDIR
    ClearErrors
    !insertmacro wails.files
    ${If} ${Errors}
        !insertmacro FailInstall ${EXIT_FILES_FAILED} "${INFO_PRODUCTNAME} could not be installed to $INSTDIR. Your database is unchanged."
    ${EndIf}

    CreateShortcut "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk" "$INSTDIR\${PRODUCT_EXECUTABLE}"
    CreateShortcut "$DESKTOP\${INFO_PRODUCTNAME}.lnk" "$INSTDIR\${PRODUCT_EXECUTABLE}"

    WriteUninstaller "$INSTDIR\uninstall.exe"
    WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${INFO_COMPANYNAME}"
    WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${INFO_PRODUCTNAME}"
    WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${INFO_PRODUCTVERSION}"
    WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${PRODUCT_EXECUTABLE}"
    WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
    WriteRegStr HKCU "${UNINST_KEY}" "QuietUninstallString" "$\"$INSTDIR\uninstall.exe$\" /S"
    WriteRegStr HKCU "${UNINST_KEY}" "SettingsReady" "1"
    ${GetSize} "$INSTDIR" "/M=${PRODUCT_EXECUTABLE} /S=0K /G=0" $0 $1 $2
    WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" $0
SectionEnd

Section "uninstall"
    !insertmacro wails.setShellContext
    Call un.RequireClosed

    Delete "$INSTDIR\${PRODUCT_EXECUTABLE}"
    Delete "$INSTDIR\uninstall.exe"
    RMDir "$INSTDIR"
    Delete "$SMPROGRAMS\${INFO_PRODUCTNAME}.lnk"
    Delete "$DESKTOP\${INFO_PRODUCTNAME}.lnk"
    DeleteRegKey HKCU "${UNINST_KEY}"
    DetailPrint "Your data was kept in ${DATA_DIR}"
SectionEnd
