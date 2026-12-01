param(
  [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path,
  [string]$VersionName = "1.2.0",
  [int]$VersionCode = 3,
  [string]$Keystore = "",
  [string]$KeyAlias = "dsh",
  [string]$StorePass = "dshandroid",
  [string]$KeyPass = "dshandroid"
)

$ErrorActionPreference = "Stop"

$androidSrc = Join-Path $Root "android"
$web = Join-Path $Root "webroot"
$out = Join-Path $Root "build"
$dist = Join-Path $Root "dist"
$work = Join-Path $out "apk"
$assets = Join-Path $work "assets"
$compiled = Join-Path $work "compiled.zip"
$base = Join-Path $work "base.apk"
$aligned = Join-Path $work "aligned.apk"
$final = Join-Path $dist "dsh-companion.apk"
if (-not $Keystore) { $Keystore = Join-Path $out "dsh.keystore" }

# The Android SDK is intentionally not committed. See docs/BUILD.md.
$bt = Join-Path $Root "sdk\bt\android-14"
$androidJar = Join-Path $Root "sdk\plat\android-34\android.jar"
if (-not (Test-Path (Join-Path $bt "aapt2.exe")) -or -not (Test-Path $androidJar)) {
  throw "Android SDK not found. Put build-tools 34 under sdk\bt\android-14 and platform android-34 under sdk\plat\android-34 (see docs/BUILD.md)."
}

function Find-JdkBin {
  $candidates = @()
  if ($env:JAVA_HOME) { $candidates += (Join-Path $env:JAVA_HOME "bin") }
  $java = Get-Command java -ErrorAction SilentlyContinue
  if ($java) { $candidates += (Split-Path $java.Source -Parent) }
  foreach ($base in @("C:\Program Files\Java", "C:\Program Files\Eclipse Adoptium", "C:\Program Files\Microsoft\jdk")) {
    if (Test-Path $base) {
      $candidates += @(Get-ChildItem $base -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName "bin" })
    }
  }
  foreach ($c in $candidates) {
    if ((Test-Path (Join-Path $c "javac.exe")) -and (Test-Path (Join-Path $c "jar.exe"))) { return $c }
  }
  throw "JDK 17 not found. Set JAVA_HOME to a JDK (not a JRE) and retry."
}

$jdkBin = Find-JdkBin
$jarTool = Join-Path $jdkBin "jar.exe"
$javac = Join-Path $jdkBin "javac.exe"
$keytool = Join-Path $jdkBin "keytool.exe"
$d8 = Join-Path $bt "d8.bat"
$aapt2 = Join-Path $bt "aapt2.exe"
$zipalign = Join-Path $bt "zipalign.exe"
$apksigner = Join-Path $bt "apksigner.bat"

New-Item -ItemType Directory -Force -Path $out, $dist | Out-Null
if (Test-Path $work) { Remove-Item -Recurse -Force $work }
New-Item -ItemType Directory -Force -Path $work, $assets, (Join-Path $assets "webroot"), `
  (Join-Path $work "gen"), (Join-Path $work "classes"), (Join-Path $work "dex") | Out-Null

Write-Host "==> Copying web UI assets"
Copy-Item -Path (Join-Path $web "*") -Destination (Join-Path $assets "webroot") -Recurse -Force

Write-Host "==> Compiling resources"
& $aapt2 compile --dir (Join-Path $androidSrc "res") -o $compiled
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

Write-Host "==> Linking APK"
& $aapt2 link -o $base -I $androidJar --manifest (Join-Path $androidSrc "AndroidManifest.xml") `
  --java (Join-Path $work "gen") --min-sdk-version 23 --target-sdk-version 34 `
  --version-code $VersionCode --version-name $VersionName --auto-add-overlay $compiled
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "==> Packaging web assets"
& $jarTool uf $base -C $work assets
if ($LASTEXITCODE -ne 0) { throw "jar assets failed" }

Write-Host "==> Compiling Java"
$javaFiles = @(Get-ChildItem -Path $androidSrc -Recurse -Filter "*.java" | ForEach-Object { $_.FullName })
$javaFiles += @(Get-ChildItem -Path (Join-Path $work "gen") -Recurse -Filter "*.java" | ForEach-Object { $_.FullName })
$lambdaStubs = Join-Path $bt "core-lambda-stubs.jar"
& $javac -source 1.8 -target 1.8 -encoding UTF-8 -bootclasspath "$androidJar;$lambdaStubs" `
  -d (Join-Path $work "classes") @javaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Host "==> Dexing"
$classFiles = @(Get-ChildItem -Path (Join-Path $work "classes") -Recurse -Filter "*.class" | ForEach-Object { $_.FullName })
& $d8 --lib $androidJar --min-api 23 --output (Join-Path $work "dex") @classFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

Write-Host "==> Packaging classes.dex"
& $jarTool uf $base -C (Join-Path $work "dex") classes.dex
if ($LASTEXITCODE -ne 0) { throw "jar update failed" }

Write-Host "==> Aligning"
& $zipalign -f 4 $base $aligned
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

if (-not (Test-Path $Keystore)) {
  Write-Host "==> Generating a local signing key (do not commit it)"
  & $keytool -genkeypair -keystore $Keystore -alias $KeyAlias -keyalg RSA -keysize 2048 -validity 10000 `
    -storepass $StorePass -keypass $KeyPass -dname "CN=DSH Companion,O=wyc3161,C=CN"
  if ($LASTEXITCODE -ne 0) { throw "keytool failed" }
}

Write-Host "==> Signing"
& $apksigner sign --ks $Keystore --ks-key-alias $KeyAlias `
  --ks-pass "pass:$StorePass" --key-pass "pass:$KeyPass" --out $final $aligned
if ($LASTEXITCODE -ne 0) { throw "apksigner failed" }

& $apksigner verify --print-certs $final
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed" }

$size = (Get-Item $final).Length
Write-Host ("==> Built {0} ({1:N0} bytes)" -f $final, $size)
