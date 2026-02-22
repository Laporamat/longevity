# Push โปรเจกต์ longevity ขึ้น GitHub (ชื่อ repo: longevity)
# ใช้: เปิด PowerShell ในโฟลเดอร์โปรเจกต์ แล้วรัน .\scripts\push-github.ps1
# หรือแก้ค่า $GitHubUser ด้านล่างให้เป็น username GitHub ของคุณ แล้วรัน

$GitHubUser = "YOUR_GITHUB_USERNAME"   # <-- แก้เป็น username จริง
$RepoName = "longevity"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

Set-Location $ProjectRoot

if (-not (Test-Path .git)) {
    git init
    git add .
    git commit -m "Initial commit: Longevity Hub - health dashboard, protocol, tracker, chat, APIs"
} else {
    git add .
    git status
    $msg = Read-Host "Commit message (Enter = default)"
    if ([string]::IsNullOrWhiteSpace($msg)) { $msg = "Update: Longevity Hub" }
    git commit -m $msg
}

$remoteUrl = "https://github.com/$GitHubUser/$RepoName.git"
$exists = git remote get-url origin 2>$null
if (-not $exists) {
    git remote add origin $remoteUrl
    Write-Host "Added remote: $remoteUrl"
} else {
    git remote set-url origin $remoteUrl
    Write-Host "Set remote: $remoteUrl"
}

Write-Host "Push ขึ้น GitHub: git push -u origin main"
Write-Host "ถ้า branch เป็น master: git branch -M main แล้วค่อย git push -u origin main"
git branch -M main 2>$null
git push -u origin main
