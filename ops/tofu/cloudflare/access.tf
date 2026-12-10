# Cloudflare Access: sits in front of apps and requires login before a request enters the tunnel.

# ---------- Identity providers (IdP) ----------

# One-time PIN by email. Fallback: Proxmox stays reachable if Keycloak is down.
resource "cloudflare_zero_trust_access_identity_provider" "otp" {
  account_id = local.account_id
  name       = "One-time PIN"
  type       = "onetimepin"
  config     = {}
}

# Keycloak via OpenID Connect
resource "cloudflare_zero_trust_access_identity_provider" "keycloak" {
  account_id = local.account_id
  name       = "Keycloak"
  type       = "oidc"

  config = {
    client_id        = "cloudflare-access"
    client_secret    = var.keycloak_client_secret
    auth_url         = "${local.keycloak_oidc}/auth"
    token_url        = "${local.keycloak_oidc}/token"
    certs_url        = "${local.keycloak_oidc}/certs"
    scopes           = ["openid", "email", "profile"]
    email_claim_name = "email"
    pkce_enabled     = true
  }
}

# ---------- Shared policy ----------

resource "cloudflare_zero_trust_access_policy" "owners" {
  account_id       = local.account_id
  name             = "Homelab owners"
  decision         = "allow"
  session_duration = "24h"

  include = [
    for e in var.allowed_emails : { email = { email = e } }
  ]
}

# ---------- Applications ----------

# Proxmox: log in with Keycloak, OTP as fallback
resource "cloudflare_zero_trust_access_application" "pve" {
  account_id       = local.account_id
  name             = "Proxmox"
  type             = "self_hosted"
  domain           = "pve.quocdinh.dev"
  session_duration = "24h"

  allowed_idps = [
    cloudflare_zero_trust_access_identity_provider.keycloak.id,
    cloudflare_zero_trust_access_identity_provider.otp.id,
  ]

  policies = [{
    id         = cloudflare_zero_trust_access_policy.owners.id
    precedence = 1
  }]
}

# Keycloak admin console: OTP ONLY. Protecting Keycloak with Keycloak itself
# would lock us out whenever Keycloak is broken.
resource "cloudflare_zero_trust_access_application" "keycloak_admin" {
  account_id                = local.account_id
  name                      = "Keycloak admin"
  type                      = "self_hosted"
  domain                    = "auth.quocdinh.dev/admin"
  session_duration          = "8h"
  allowed_idps              = [cloudflare_zero_trust_access_identity_provider.otp.id]
  auto_redirect_to_identity = true

  policies = [{
    id         = cloudflare_zero_trust_access_policy.owners.id
    precedence = 1
  }]
}
