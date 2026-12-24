$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location $RootDir

if (-not (Test-Path ".env")) {
    Write-Error "Khong tim thay file .env o thu muc goc. Hay copy tu .env.example va cau hinh truoc."
    exit 1
}

$envLines = Get-Content ".env"
$envMap = @{}
foreach ($line in $envLines) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$') {
        $envMap[$matches[1]] = $matches[2].Trim()
    }
}

$uploadDir = $envMap["UPLOAD_DIR"]
if ([string]::IsNullOrWhiteSpace($uploadDir)) {
    $uploadDir = "Z:\SecureCloudDrive_Vault"
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host " SecureCloud Drive - Demo HTTPS & Luu tru Google Drive (O Z:)" -ForegroundColor Cyan
Write-Host "============================================================`n" -ForegroundColor Cyan

if ($uploadDir -match '^[zZ]:') {
    if (-not (Test-Path "Z:\")) {
        Write-Error "Khong tim thay o dia Z:\! Hay mo RaiDrive de ket noi Google Drive vao o Z:\ roi thu lai."
        exit 1
    }
    if (-not (Test-Path $uploadDir)) {
        New-Item -ItemType Directory -Force -Path $uploadDir | Out-Null
    }
    Write-Host "[Storage] San sang luu file ma hoa AES-256-GCM tai: $uploadDir" -ForegroundColor Green
}

Write-Host "[1/4] Dang khoi chay MongoDB (Auth), Frontend SPA va Nginx HTTPS..." -ForegroundColor Cyan
$prevErrPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
docker compose rm -sf api 2>&1 | Out-Null
docker compose up --build -d mongo web nginx
$upExit = $LASTEXITCODE
$ErrorActionPreference = $prevErrPref
if ($upExit -ne 0) {
    Write-Error "Docker Compose khoi chay that bai. Kiem tra Docker Desktop da bat chua."
    exit 1
}

Write-Host "[2/4] Dang cho MongoDB khoe manh..." -ForegroundColor Cyan
for ($i = 1; $i -le 30; $i++) {
    $mongoState = docker inspect --format "{{.State.Health.Status}}" securecloud-mongo 2>$null
    if ($mongoState -eq "healthy") {
        Write-Host "[MongoDB] Healthy (127.0.0.1:27017, Auth Enabled)" -ForegroundColor Green
        break
    }
    if ($i -eq 30) {
        Write-Error "MongoDB khong san sang sau 60 giay."
        exit 1
    }
    Start-Sleep -Seconds 2
}

$apiProcess = $null
try {
    # Kiem tra xem cong 5000 da co Backend API chay san chua
    $existingPort = Get-NetTCPConnection -LocalPort 5000 -State Listen -ErrorAction SilentlyContinue
    if ($existingPort) {
        Write-Host "[3/4] Cong 5000 da co process API dang chay (su dung tien trinh hien tai)." -ForegroundColor Yellow
    } else {
        Write-Host "[3/4] Dang khoi chay Backend API (Node.js tren Windows voi quyen truy cap $uploadDir)..." -ForegroundColor Cyan
        $apiOutLog = Join-Path $RootDir "backend\api.log"
        $apiErrLog = Join-Path $RootDir "backend\api.err.log"
        $apiProcess = Start-Process -FilePath "node" `
            -ArgumentList "backend/src/server.js" `
            -WorkingDirectory $RootDir `
            -RedirectStandardOutput $apiOutLog `
            -RedirectStandardError $apiErrLog `
            -PassThru `
            -WindowStyle Hidden
    }

    Write-Host "[4/4] Dang cho API HTTPS san sang tai https://localhost/api/health ..." -ForegroundColor Cyan
    $healthy = $false
    $ErrorActionPreference = "Continue"
    for ($i = 1; $i -le 30; $i++) {
        $res = node --no-warnings -e "process.env.NODE_TLS_REJECT_UNAUTHORIZED='0'; fetch('https://localhost/api/health').then(r=>r.json()).then(d=>{console.log(JSON.stringify(d));process.exit(d.status==='ok'?0:1)}).catch(()=>process.exit(1))" 2>$null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[Health] $res" -ForegroundColor Green
            $healthy = $true
            break
        }
        Start-Sleep -Seconds 2
    }
    $ErrorActionPreference = "Stop"

    if (-not $healthy) {
        Write-Error "API khong phan hoi qua https://localhost/api/health. Kiem tra log tai backend\api.log va backend\api.err.log"
        exit 1
    }

    $cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
    $sshCmd = Get-Command ssh -ErrorAction SilentlyContinue
    $namedCfg = Join-Path $RootDir "cloudflared-drive.yml"

    $ErrorActionPreference = "Continue"
    $tunnelStarted = $false

    if ($cfCmd -and (Test-Path $namedCfg)) {
        Write-Host "`n[Tunnel] Dang mo Cloudflare Named Tunnel (https://drive.dxhiep.id.vn)..." -ForegroundColor Cyan
        Write-Host "Copy link https://drive.dxhiep.id.vn gui cho giang vien!" -ForegroundColor Yellow
        Write-Host "Nhan Ctrl+C de tat tunnel va backend khi demo xong.`n" -ForegroundColor Gray
        cloudflared tunnel --config $namedCfg run backend2 2>&1
        if ($LASTEXITCODE -eq 0) {
            $tunnelStarted = $true
        } else {
            Write-Warning "Named Tunnel gap loi. Thu chuyen sang tunnel du phong..."
        }
    }

    if (-not $tunnelStarted -and $cfCmd) {
        Write-Host "`n[Tunnel] Dang thu mo Cloudflare Quick Tunnel (https://*.trycloudflare.com)..." -ForegroundColor Cyan
        cloudflared tunnel --config NUL --url https://localhost:443 --no-tls-verify 2>&1
        if ($LASTEXITCODE -eq 0) {
            $tunnelStarted = $true
        } else {
            Write-Warning "Cloudflare Quick Tunnel tam thoi khong kha dung. Chuyen sang SSH Tunnel du phong (localhost.run)..."
        }
    }

    if (-not $tunnelStarted) {
        if (-not $sshCmd) {
            Write-Error "Khong tim thay 'ssh' de mo tunnel du phong."
            exit 1
        }
        Write-Host "`n[Tunnel] Dang mo HTTPS Tunnel qua localhost.run (https://*.lhr.life)..." -ForegroundColor Cyan
        Write-Host "Copy link https://...lhr.life hien ben duoi de gui cho giang vien!" -ForegroundColor Yellow
        Write-Host "Nhan Ctrl+C de tat tunnel va backend khi demo xong.`n" -ForegroundColor Gray
        ssh -o StrictHostKeyChecking=no -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -R 80:127.0.0.1:8080 nokey@localhost.run 2>&1
    }
}
finally {
    if ($apiProcess -and -not $apiProcess.HasExited) {
        Write-Host "`n[Cleanup] Dang dung Backend API..." -ForegroundColor Gray
        Stop-Process -Id $apiProcess.Id -Force -ErrorAction SilentlyContinue
    }
}
