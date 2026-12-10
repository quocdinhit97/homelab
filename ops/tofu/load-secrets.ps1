# Load the secrets of one OpenTofu folder into env vars of the current PowerShell session.
# Usage (from the repo root):
#   . ops/tofu/load-secrets.ps1 ops/tofu/cloudflare
#   tofu -chdir=ops/tofu/cloudflare plan
# The leading dot is required: it runs the script in this session, so the env vars survive after it ends.

param([Parameter(Mandatory)][string]$Dir)

$file = Join-Path $Dir "secrets.sops.yaml"
$s = sops -d --output-type json $file | ConvertFrom-Json
if (-not $s) { throw "Could not decrypt $file (missing age key?)" }

# Env var names read by the provider, the backend or OpenTofu itself
$map = @{
  cloudflare_api_token   = "CLOUDFLARE_API_TOKEN"
  pg_conn_str            = "PG_CONN_STR"
  state_passphrase       = "TF_VAR_state_passphrase"
  keycloak_client_secret = "TF_VAR_keycloak_client_secret"
  allowed_emails         = "TF_VAR_allowed_emails"
}

foreach ($k in $map.Keys) {
  if ($s.PSObject.Properties.Name -contains $k) {
    Set-Item -Path "Env:$($map[$k])" -Value $s.$k
  }
}
Write-Host "Loaded secrets from $file"
