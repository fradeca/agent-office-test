# Pubblica il sito del curriculum su GitHub Pages (link pubblico).
# Uso (da PowerShell, nella root del repo):
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\francesco-delli-carri\pubblica-sito.ps1
# Fa tutto da solo: ritaglia la foto, committa solo il sito, pusha su main,
# attiva GitHub Pages se serve e stampa/apre il link pubblico finale.
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path $PSScriptRoot -Parent
Set-Location $repoRoot
$url = 'https://fradeca.github.io/agent-office-test/francesco-delli-carri/'

Write-Host '== 1/5 Ritaglio foto personale ==' -ForegroundColor Cyan
& "$PSScriptRoot\crop-foto.ps1"
$foto = Join-Path $PSScriptRoot 'assets\foto-francesco.jpg'
if (-not (Test-Path $foto)) { throw "Ritratto non creato: $foto" }
Write-Host "Foto OK: $foto"

Write-Host '== 2/5 Preparazione commit ==' -ForegroundColor Cyan
Remove-Item -LiteralPath (Join-Path $repoRoot 'crop-probe.ps1') -ErrorAction SilentlyContinue
git add francesco-delli-carri README.md
git status --short

git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  Write-Host 'Nessuna modifica da committare (sito gia aggiornato).'
} else {
  Write-Host '== 3/5 Commit e push ==' -ForegroundColor Cyan
  git commit -m 'Add Francesco Delli Carri CV site'
}

Write-Host '== 4/5 Push su main ==' -ForegroundColor Cyan
git pull --rebase origin main
git push origin main

Write-Host '== 5/5 GitHub Pages ==' -ForegroundColor Cyan
$pagesGiaAttivo = $false
try {
  gh api repos/fradeca/agent-office-test/pages 2>$null | Out-Null
  $pagesGiaAttivo = ($LASTEXITCODE -eq 0)
} catch { $pagesGiaAttivo = $false }

if ($pagesGiaAttivo) {
  Write-Host 'Pages gia attivo.'
} else {
  Write-Host 'Attivo GitHub Pages (branch main, root)...'
  gh api repos/fradeca/agent-office-test/pages -X POST -f 'source[branch]=main' -f 'source[path]=/'
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'AVVISO: attivazione automatica Pages non riuscita.' -ForegroundColor Yellow
    Write-Host 'Falla a mano: https://github.com/fradeca/agent-office-test/settings/pages -> Source: Deploy from a branch -> Branch: main / (root) -> Save.'
  }
}

Write-Host 'Verifico il link pubblico (puo richiedere 1-2 minuti)...'
for ($i = 1; $i -le 24; $i++) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 15
    if ($r.StatusCode -eq 200) {
      Write-Host ''
      Write-Host 'FATTO! Il sito e online:' -ForegroundColor Green
      Write-Host $url -ForegroundColor Green
      Start-Process $url
      return
    }
  } catch { }
  Start-Sleep -Seconds 5
}
Write-Host "Il push e andato a buon fine ma il link non risponde ancora (Pages puo impiegare qualche minuto)." -ForegroundColor Yellow
Write-Host "Riprova tra poco: $url"
