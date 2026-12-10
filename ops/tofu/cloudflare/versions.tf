# Versions, where state is stored and how it is encrypted.

terraform {
  # 1.8+ allows variables inside the encryption block
  required_version = ">= 1.8.0"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.20" # https://github.com/cloudflare/terraform-provider-cloudflare/releases
    }
  }

  # State lives in the PostgreSQL LXC 10.10.50.25, database `tofu_state`, one schema per folder.
  # The connection string comes from the PG_CONN_STR env var (loaded by ops/tofu/load-secrets.ps1),
  # so no password is stored in this file.
  backend "pg" {
    schema_name = "cloudflare"
  }

  # State contains secrets (Keycloak client secret, tokens...), so encrypt it before writing to PostgreSQL.
  # Losing the passphrase means losing the state: keep it in secrets.sops.yaml AND a password manager.
  encryption {
    key_provider "pbkdf2" "main" {
      passphrase = var.state_passphrase
    }

    method "aes_gcm" "main" {
      keys = key_provider.pbkdf2.main
    }

    state {
      method   = method.aes_gcm.main
      enforced = true # refuse to run without the passphrase, never write plaintext state
    }

    plan {
      method   = method.aes_gcm.main
      enforced = true
    }
  }
}

# Token is read from the CLOUDFLARE_API_TOKEN env var
provider "cloudflare" {}
