# Secret variables: no defaults, loaded from secrets.sops.yaml through TF_VAR_* env vars.

variable "state_passphrase" {
  description = "State encryption passphrase (at least 16 characters)"
  type        = string
  sensitive   = true
}

variable "keycloak_client_secret" {
  description = "Client secret of the `cloudflare-access` client in the Keycloak homelab realm"
  type        = string
  sensitive   = true
}

variable "allowed_emails" {
  description = "Emails allowed into Access-protected apps. Kept secret so the public repo does not leak them."
  type        = list(string)
  sensitive   = true
}
