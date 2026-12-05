<#
.SYNOPSIS
  Define os dois segredos de TESTE do Stripe usados pela função de ensaio stripe-webhook-teste:
    TESTE_STRIPE_SECRET_KEY      (sk_test_… da área restrita "ProvenDrop")
    TESTE_STRIPE_WEBHOOK_SECRET  (whsec_… do endpoint de webhook de teste)
  Pede-os sem eco, recusa chaves reais, passa-os ao Supabase por um ficheiro temporário só legível por ti e apaga-o.
  Não mexe nos segredos reais (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\segredos-teste.ps1
#>
[CmdletBinding()]
param([string]$ProjectRef = "maljrfgnnhtrjunnwlre")
$ErrorActionPreference = "Stop"

function LerSegredo($nome, $prefixo) {
  $s = Read-Host "$nome ($prefixo..., sem eco)" -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { $v = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b).Trim() } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
  if ($v -notlike "$prefixo*") { Write-Host "ERRO: $nome tem de comecar por $prefixo" -ForegroundColor Red; exit 1 }
  return $v
}

$chave = LerSegredo "TESTE_STRIPE_SECRET_KEY" "sk_test_"
$whsec = LerSegredo "TESTE_STRIPE_WEBHOOK_SECRET" "whsec_"

$tmp = Join-Path $env:TEMP ("pd-teste-" + [Guid]::NewGuid().ToString("N") + ".env")
try {
  [IO.File]::WriteAllText($tmp, "TESTE_STRIPE_SECRET_KEY=$chave`nTESTE_STRIPE_WEBHOOK_SECRET=$whsec`n")
  & icacls $tmp /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
  & supabase secrets set --project-ref $ProjectRef --env-file $tmp | Out-Null
  if ($LASTEXITCODE -ne 0) { Write-Host "ERRO: supabase secrets set falhou" -ForegroundColor Red; exit 1 }
  Write-Host "Feito: TESTE_STRIPE_SECRET_KEY e TESTE_STRIPE_WEBHOOK_SECRET definidos." -ForegroundColor Green
} finally {
  if (Test-Path $tmp) { [IO.File]::WriteAllText($tmp, ("0" * 4096)); Remove-Item $tmp -Force }
  $chave = $null; $whsec = $null
}
