#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"

$cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cfCmd) {
    Write-Error "Khong tim thay cloudflared.exe tren he thong."
    exit 1
}

$cfPath = $cfCmd.Source
Write-Host "Dang cau hinh Windows Firewall cho Cloudflare Tunnel ($cfPath)..." -ForegroundColor Cyan

# Xoa rule cu trung ten neu co de tao lai sach se
Get-NetFirewallRule -DisplayName "SecureCloud-Cloudflared-Outbound-*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule

New-NetFirewallRule `
    -DisplayName "SecureCloud-Cloudflared-Outbound-7844-UDP" `
    -Direction Outbound `
    -Action Allow `
    -Protocol UDP `
    -RemotePort 7844 `
    -Program $cfPath `
    -Profile Any | Out-Null

New-NetFirewallRule `
    -DisplayName "SecureCloud-Cloudflared-Outbound-7844-TCP" `
    -Direction Outbound `
    -Action Allow `
    -Protocol TCP `
    -RemotePort 7844 `
    -Program $cfPath `
    -Profile Any | Out-Null

New-NetFirewallRule `
    -DisplayName "SecureCloud-Cloudflared-Outbound-443-TCP" `
    -Direction Outbound `
    -Action Allow `
    -Protocol TCP `
    -RemotePort 443 `
    -Program $cfPath `
    -Profile Any | Out-Null

Write-Host "[OK] Da tao cac rule Outbound Allow cho cloudflared (QUIC/UDP 7844, TCP 7844, HTTPS/TCP 443)." -ForegroundColor Green
Write-Host "Luu y: Cloudflare Tunnel chi ket noi Outbound, KHONG can mo bat ky cong Inbound nao tren Router/Windows Firewall." -ForegroundColor Yellow

Get-NetFirewallRule -DisplayName "SecureCloud-Cloudflared-Outbound-*" |
    Select-Object DisplayName, Direction, Action, Enabled |
    Format-Table -AutoSize
