param(
  [switch]$Uninstall
)

$ErrorActionPreference = 'Stop'
$rootDir = Split-Path -Parent $PSScriptRoot
$startupDir = [Environment]::GetFolderPath('Startup')
$desktopDir = [Environment]::GetFolderPath('Desktop')
$startupVbs = Join-Path $startupDir 'Mavity-AutoAttach.vbs'
$desktopShortcut = Join-Path $desktopDir 'Antigravity (Mavity).lnk'
$agyExe = Join-Path $env:LOCALAPPDATA 'Programs\antigravity\Antigravity.exe'

if ($Uninstall) {
  if (Test-Path $startupVbs) { Remove-Item $startupVbs -Force }
  if (Test-Path $desktopShortcut) { Remove-Item $desktopShortcut -Force }
  Write-Host '[Mavity] Auto-start and desktop shortcut removed.'
  exit 0
}

# Find real node.exe (prefer actual Volta Node binary over shim so wscript.exe launches cleanly)
$nodeExe = $null
$voltaRoot = Join-Path $env:LOCALAPPDATA 'Volta\tools\image\node'
if (Test-Path $voltaRoot) {
  $latest = Get-ChildItem $voltaRoot -Directory | Sort-Object Name -Descending | Select-Object -First 1
  if ($latest) {
    $candidate = Join-Path $latest.FullName 'node.exe'
    if (Test-Path $candidate) { $nodeExe = $candidate }
  }
}
if (-not $nodeExe) {
  $nodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
}
if (-not $nodeExe -or -not (Test-Path $nodeExe)) {
  throw 'Node.js not found. Please install Node.js >= 18 first.'
}

# 1. Create silent Windows Startup daemon so Mavity automatically attaches whenever Antigravity opens
$launchJs = Join-Path $rootDir 'scripts\launch.js'
$vbsContent = @"
Set shell = CreateObject("WScript.Shell")
shell.CurrentDirectory = "$rootDir"
shell.Run """$nodeExe"" ""$launchJs""", 0, False
"@
Set-Content -Path $startupVbs -Value $vbsContent -Encoding ASCII

# 2. Create Desktop shortcut "Antigravity (Mavity)" with native Antigravity icon + CDP flags
$wshell = New-Object -ComObject WScript.Shell
$lnk = $wshell.CreateShortcut($desktopShortcut)
if (Test-Path $agyExe) {
  $lnk.TargetPath = $agyExe
  $lnk.Arguments = '--remote-debugging-port=9222 --remote-allow-origins=*'
  $lnk.IconLocation = "$agyExe,0"
} else {
  $lnk.TargetPath = Join-Path $rootDir 'start-mavity.vbs'
}
$lnk.WorkingDirectory = $rootDir
$lnk.Description = 'Launch Antigravity with Mavity enabled'
$lnk.Save()

Write-Host '[Mavity] Installed seamless auto-attach!'
Write-Host "  - Login daemon : $startupVbs"
Write-Host "  - Shortcut     : $desktopShortcut"
Write-Host 'Starting background auto-attach daemon now...'
Start-Process -FilePath 'wscript.exe' -ArgumentList "`"$startupVbs`"" -WindowStyle Hidden
Write-Host 'Done! Mavity will now auto-attach whenever Antigravity opens or restarts (including account switches).'
