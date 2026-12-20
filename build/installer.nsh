!macro customCheckAppRunning
  ; ferme proprement Koalaplan s'il est ouvert (le plan en cours est sauvegardé automatiquement)
  nsExec::Exec 'taskkill /IM "${APP_EXECUTABLE_FILENAME}"'
  Pop $R0
  ${if} $R0 == "0"
    Sleep 1500
    nsExec::Exec 'taskkill /F /T /IM "${APP_EXECUTABLE_FILENAME}"'
    Pop $R0
    Sleep 500
  ${endIf}
!macroend
