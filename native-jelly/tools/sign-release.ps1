# 幫 Play 的上傳檔簽名（只在負責人自己的 Windows 電腦上跑）。
# 金鑰和密碼只留在這台電腦：不進 GitHub、不進聊天、不寫進任何檔案。
#   第一次跑：做一把新的「上傳金鑰」，放在 C:\Users\<你>\wobble-isles-key\upload.jks，要你自己想一個密碼
#   之後每次：用同一把金鑰簽
# 用法：在 PowerShell 打
#   powershell -ExecutionPolicy Bypass -File sign-release.ps1 -Aab .\wobble-isles-0.20.0-unsigned.aab
param([Parameter(Mandatory=$true)][string]$Aab,[string]$Key="$HOME\wobble-isles-key\upload.jks")
$ErrorActionPreference='Stop'
function Tool($n){
  if($env:JAVA_HOME){$p=Join-Path $env:JAVA_HOME "bin\$n.exe";if(Test-Path $p){return $p}}
  $c=Get-Command "$n.exe" -ErrorAction SilentlyContinue;if($c){return $c.Source}
  throw "找不到 $n。請先安裝 JDK 21（Temurin），裝完重開 PowerShell 再試一次。"}
function Plain($s){$b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s);try{[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)}}
$keytool=Tool 'keytool';$jarsigner=Tool 'jarsigner'
$Aab=(Resolve-Path $Aab).Path;$Key=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Key)
# 金鑰放在 Git 資料夾裡很容易不小心傳上去 → 不准
$d=Split-Path $Key;while($d){if(Test-Path (Join-Path $d '.git')){throw "金鑰不能放在 Git 資料夾裡（$d）。請換一個位置。"};$d=Split-Path $d}
$own=[bool]$env:WI_KEY_PASS;$new=-not (Test-Path $Key)
try{
  if(-not $own){
    $p=Plain (Read-Host '金鑰的密碼（打字時看不到是正常的）' -AsSecureString)
    if($new){if($p.Length -lt 8){throw '密碼至少 8 個字。'};if($p -cne (Plain (Read-Host '再打一次' -AsSecureString))){throw '兩次密碼不一樣，請重跑一次。'}}
    $env:WI_KEY_PASS=$p}
  if($new){
    New-Item -ItemType Directory -Force (Split-Path $Key)|Out-Null
    & $keytool -genkeypair -keystore $Key -storetype PKCS12 -storepass:env WI_KEY_PASS -alias upload -keyalg RSA -keysize 4096 -validity 10950 -dname 'CN=DemjaStudio'
    if($LASTEXITCODE -ne 0){throw '做金鑰失敗。'}
    Write-Host "做好新的上傳金鑰：$Key" -ForegroundColor Green}
  $out=[IO.Path]::ChangeExtension(($Aab -replace '-unsigned(?=\.aab$)',''),$null).TrimEnd('.')+'-signed.aab'
  & $jarsigner -keystore $Key -storepass:env WI_KEY_PASS -sigalg SHA256withRSA -digestalg SHA-256 -signedjar $out $Aab upload
  if($LASTEXITCODE -ne 0){throw '簽名失敗。最常見的原因是密碼打錯。'}
  & $jarsigner -verify $out
  if($LASTEXITCODE -ne 0){throw '簽完之後檢查沒過，請不要上傳這個檔案。'}
  Write-Host "簽好了：$out" -ForegroundColor Green
  if($new){Write-Host "現在就把這個資料夾備份到兩個地方（例如隨身碟和自己的雲端硬碟），密碼另外記：$(Split-Path $Key)" -ForegroundColor Yellow}
}finally{if(-not $own){Remove-Item Env:WI_KEY_PASS -ErrorAction SilentlyContinue}}
