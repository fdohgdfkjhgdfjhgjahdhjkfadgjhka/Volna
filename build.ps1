param([Parameter(Mandatory=$true)][string]$ElectronZip,[string]$ISCC="ISCC.exe")
$ErrorActionPreference='Stop'
$zip=(Resolve-Path -LiteralPath $ElectronZip).Path
$compiler=(Get-Command $ISCC -CommandType Application).Source
Set-Location $PSScriptRoot
$version=(Get-Content app/package.json -Raw -Encoding utf8 | ConvertFrom-Json).version
if($version -ne '2.2.2'){throw 'Update setup.iss and package version together'}
if((Get-FileHash $zip -Algorithm SHA256).Hash -ne '911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82'){throw 'Expected Electron 45.7.0 win32 x64'}
$dest="$PSScriptRoot\dist\Volna-$version"
if(Test-Path -LiteralPath $dest){throw 'Use a fresh dist directory. Never package a running copy.'}
$bundle="$dest\resources\app"
New-Item -ItemType Directory -Path $bundle -Force | Out-Null
tar.exe -xf $zip -C $dest
if($LASTEXITCODE){throw 'Unpack failed'}
Rename-Item -LiteralPath "$dest\electron.exe" -NewName Volna.exe
Remove-Item -LiteralPath "$dest\resources\default_app.asar" -ErrorAction SilentlyContinue
Copy-Item README-RU.txt $dest
$files='catalog.js discord.js compact.css history.js index.html island-preload.js island.css island.html island.js lyrics.js main.js orb20.css package.json policy.js preload.js public.pem resume.js service.js shell20.css shell20.js studio.js style.css ui.js updates.js Volna.ico' -split ' '
foreach($file in $files){
 if($file.EndsWith('.js')){node --check "app/$file";if($LASTEXITCODE){throw $file}}
 Copy-Item -LiteralPath "app/$file" $bundle
}
$d="$env:windir\Microsoft.NET\Framework64\v4.0.30319"
$meta="$env:windir\System32\WinMetadata"
& "$d\csc.exe" /nologo /target:exe /optimize+ "/out:$bundle\GameMode.exe" "$PSScriptRoot\app\GameMode.cs"
if($LASTEXITCODE){throw 'GameMode'}
& "$d\csc.exe" /nologo /target:exe /optimize+ "/out:$bundle\Output.exe" /r:System.Web.Extensions.dll "/r:$meta\Windows.Devices.winmd" "/r:$meta\Windows.Foundation.winmd" "/r:$d\System.Runtime.WindowsRuntime.dll" "/r:$d\System.Runtime.dll" "$PSScriptRoot\app\Output.cs"
if($LASTEXITCODE){throw 'Output'}
& $compiler /Q setup.iss
if($LASTEXITCODE){throw 'Installer'}
$f=Get-Item "dist\Volna-$version-Setup-x64.exe"
"$((Get-FileHash $f).Hash.ToLower())  $($f.Name)" | Set-Content "$($f.FullName).sha256" -Encoding ascii
$f.Length
