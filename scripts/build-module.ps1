param(
  [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path,
  [string]$VersionName = "1.2.1",
  [int]$VersionCode = 4
)

$ErrorActionPreference = "Stop"

$moduleSrc = Join-Path $Root "module"
$web = Join-Path $Root "webroot"
$out = Join-Path $Root "build"
$dist = Join-Path $Root "dist"
$stage = Join-Path $out "module-stage"
$zipPath = Join-Path $dist ("dsh-module-v" + $VersionName + ".zip")
$apk = Join-Path $dist "dsh-companion.apk"

New-Item -ItemType Directory -Force -Path $out, $dist | Out-Null

Write-Host "==> Building companion APK"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "build-apk.ps1") `
  -Root $Root -VersionName $VersionName -VersionCode $VersionCode
if ($LASTEXITCODE -ne 0) { throw "APK build failed" }
if (-not (Test-Path $apk)) { throw "Missing $apk" }

Write-Host "==> Staging module"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path $stage | Out-Null

Copy-Item -Path (Join-Path $moduleSrc "*") -Destination $stage -Recurse -Force
Copy-Item -Path $web -Destination (Join-Path $stage "webroot") -Recurse -Force
New-Item -ItemType Directory -Force -Path (Join-Path $stage "companion") | Out-Null
Copy-Item -Path $apk -Destination (Join-Path $stage "companion\dsh-companion.apk") -Force

if (Test-Path (Join-Path $Root "README.md")) {
  Copy-Item -Path (Join-Path $Root "README.md") -Destination (Join-Path $stage "README.md") -Force
}
foreach ($extra in @("LICENSE", "NOTICE.md")) {
  if (Test-Path (Join-Path $Root $extra)) {
    Copy-Item -Path (Join-Path $Root $extra) -Destination (Join-Path $stage $extra) -Force
  }
}

# Drop stray empty directories that some installers dislike.
Get-ChildItem $stage -Recurse -Directory | Where-Object { @(Get-ChildItem $_.FullName -Force).Count -eq 0 } |
  Sort-Object { $_.FullName.Length } -Descending | Remove-Item -Force -ErrorAction SilentlyContinue

Write-Host "==> Creating zip with forward-slash entries"
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $files = Get-ChildItem $stage -Recurse -File | Sort-Object FullName
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($stage.Length + 1).Replace('\', '/')
    $entry = $zip.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
    $entry.LastWriteTime = $f.LastWriteTime
    $input = [System.IO.File]::OpenRead($f.FullName)
    $output = $entry.Open()
    try { $input.CopyTo($output) } finally { $output.Dispose(); $input.Dispose() }
  }
} finally {
  $zip.Dispose()
}

Write-Host "==> Verifying zip"
$check = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
  $names = $check.Entries | ForEach-Object { $_.FullName }
  foreach ($required in @(
    "module.prop",
    "customize.sh",
    "service.sh",
    "action.sh",
    "uninstall.sh",
    "META-INF/com/google/android/update-binary",
    "webroot/index.html",
    "webroot/js/bridge.js",
    "companion/dsh-companion.apk"
  )) {
    if ($names -notcontains $required) { throw "Missing zip entry: $required" }
  }
  if (($names | Where-Object { $_ -match '\\' }).Count -gt 0) { throw "Zip contains backslash entries" }
} finally {
  $check.Dispose()
}

$size = (Get-Item $zipPath).Length
Write-Host ("==> Built {0} ({1:N0} bytes, {2} entries)" -f $zipPath, $size, $files.Count)
