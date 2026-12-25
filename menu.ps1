# C:\Mauro\node\djloop\menu.ps1

# ===== CONFIGURAZIONE =====
$appDir        = $PSScriptRoot
$llamaDir      = "C:\llama-cpp"
$modelsDir     = "C:\llama-cpp\models"
$serverExe     = "C:\llama-cpp\llama-server.exe"
$lastModelFile = Join-Path $llamaDir ".last_model"
$llamaPidFile  = Join-Path $appDir ".llama.pid"
$nodePidFile   = Join-Path $appDir ".node.pid"
$llamaPort     = 8080
$appPort       = 3000
$llmTimeoutMs  = 300000

# ===== FUNZIONI DI SUPPORTO =====
function Write-Step {
    param([string]$Msg, [string]$Color = "Cyan")
    Write-Host "[DJ Loop] $Msg" -ForegroundColor $Color
}

function Stop-Recorded {
    param([string]$PidFile)
    if (Test-Path $PidFile) {
        $id = (Get-Content $PidFile -Raw).Trim()
        if ($id -match '^\d+$') {
            Stop-Process -Id ([int]$id) -Force -ErrorAction SilentlyContinue
        }
        Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    }
}

function Fail {
    param([string]$Msg)
    Write-Host "[Errore] $Msg" -ForegroundColor Red
    Read-Host "Premi INVIO per uscire"
    exit 1
}

# ===== CONTROLLI PRELIMINARI =====
if (-not (Test-Path $serverExe))  { Fail "llama-server non trovato: $serverExe" }
if (-not (Test-Path (Join-Path $appDir "backend\server.js"))) {
    Fail "backend\server.js non trovato in $appDir"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Fail "Node.js non installato o non presente nel PATH"
}

if (-not (Test-Path (Join-Path $appDir "node_modules"))) {
    Write-Step "node_modules mancante: eseguo npm install..." "Yellow"
    Push-Location $appDir
    npm install
    Pop-Location
}

# Pulisce .last_model se contiene dati non validi
if (Test-Path $lastModelFile) {
    $checkLast = (Get-Content $lastModelFile -Raw).Trim()
    if ($checkLast -notmatch "\.gguf$") {
        Remove-Item $lastModelFile -Force
    }
}

# ===== ELENCO MODELLI =====
# Esclude i file mmproj (proiettori multimodali), che non sono modelli autonomi
$models = @(Get-ChildItem -Path $modelsDir -Filter "*.gguf" -File |
    Where-Object { $_.Name -notlike "mmproj*" } |
    Sort-Object Name |
    Select-Object -ExpandProperty Name)

if ($models.Count -eq 0) {
    Fail "Nessun modello .gguf trovato in $modelsDir"
}

# Ultimo modello usato: posiziona il cursore su di esso
$lastModel = ""
if (Test-Path $lastModelFile) {
    $lastModel = (Get-Content $lastModelFile -Raw).Trim()
}
$selection = 0
if ($lastModel -ne "" -and $models -contains $lastModel) {
    $selection = [array]::IndexOf($models, $lastModel)
}

# ===== INTERFACCIA A FRECCE =====
Write-Host "`n=========================================" -ForegroundColor Cyan
Write-Host "       DJ Loop - Seleziona il modello LLM" -ForegroundColor Cyan
Write-Host "=========================================`n" -ForegroundColor Cyan
Write-Host "Usa le frecce SU/GIU e premi INVIO per confermare.`n" -ForegroundColor Gray

function Draw-Menu {
    param($Models, $Selection)
    for ($i = 0; $i -lt $Models.Count; $i++) {
        if ($i -eq $Selection) {
            Write-Host "  > $($Models[$i])  " -ForegroundColor Black -BackgroundColor Cyan
        } else {
            Write-Host "    $($Models[$i])  "
        }
    }
}

$startTop = [Console]::CursorTop
Draw-Menu -Models $models -Selection $selection

while ($true) {
    $key = [Console]::ReadKey($true)

    if ($key.Key -eq "UpArrow") {
        $selection--
        if ($selection -lt 0) { $selection = $models.Count - 1 }
    } elseif ($key.Key -eq "DownArrow") {
        $selection++
        if ($selection -ge $models.Count) { $selection = 0 }
    } elseif ($key.Key -eq "Enter") {
        break
    }

    [Console]::SetCursorPosition(0, $startTop)
    Draw-Menu -Models $models -Selection $selection
}

$selectedModel = $models[$selection]
Set-Content -Path $lastModelFile -Value $selectedModel -NoNewline

[Console]::SetCursorPosition(0, $startTop + $models.Count + 2)
Write-Step "Modello selezionato: $selectedModel" "Green"

# ===== ARRESTO ISTANZE PRECEDENTI =====
Stop-Recorded -PidFile $llamaPidFile
Stop-Recorded -PidFile $nodePidFile

# ===== AVVIO LLAMA-SERVER =====
$modelPath = Join-Path $modelsDir $selectedModel
Write-Step "Avvio di llama-server..."

$llamaArgs = "-m `"$modelPath`" --host 127.0.0.1 --port $llamaPort -c 8192 -t 2 -ngl 0 --timeout 1800 --jinja --metrics --reasoning off --reasoning-budget 0"
$llama = Start-Process -FilePath $serverExe -ArgumentList $llamaArgs `
    -WorkingDirectory $llamaDir -WindowStyle Minimized -PassThru
$llama.Id | Set-Content -Path $llamaPidFile

# Attesa del caricamento del modello (max 120 secondi)
Write-Step "Attendo il caricamento del modello in RAM..."
$ready = $false
for ($i = 0; $i -lt 120; $i++) {
    try {
        Invoke-RestMethod -Uri "http://127.0.0.1:$llamaPort/health" -TimeoutSec 2 | Out-Null
        $ready = $true
        break
    } catch {
        Start-Sleep -Seconds 1
    }
}

if ($ready) {
    Write-Step "llama-server pronto su http://127.0.0.1:$llamaPort" "Green"
} else {
    Write-Step "llama-server non risponde dopo 120 s: il loop partira' comunque, l'LLM sara' offline." "Yellow"
}

# ===== AVVIO BACKEND DJ LOOP =====
# Le variabili d'ambiente vengono ereditate dal processo Node avviato sotto
$env:LLM_URL        = "http://127.0.0.1:$llamaPort"
$env:LLM_TIMEOUT_MS = "$llmTimeoutMs"

Write-Step "Avvio del backend DJ Loop (timeout LLM $($llmTimeoutMs / 1000) s)..."
$node = Start-Process -FilePath "node" -ArgumentList "backend\server.js" `
    -WorkingDirectory $appDir -WindowStyle Minimized -PassThru
$node.Id | Set-Content -Path $nodePidFile

Start-Sleep -Seconds 2
Write-Step "DJ Loop attivo su http://127.0.0.1:$appPort" "Green"
Start-Process "http://127.0.0.1:$appPort"

Start-Sleep -Seconds 2