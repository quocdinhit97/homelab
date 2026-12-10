# Bring resources that ALREADY exist on Cloudflare into state instead of creating them (creating would clash).
# Run `tofu plan`: "will be imported" lines are expected. After a successful `tofu apply`,
# delete this file: imports are one-off, the resource code is what stays.
#
# Finding IDs: see ops/tofu/cloudflare/README.md, section "Tìm ID để import".
# Do NOT import things that do not exist yet (e.g. Keycloak IdP, Keycloak admin app): OpenTofu creates them.

import {
  to = cloudflare_zero_trust_tunnel_cloudflared_config.homelab
  id = "${local.account_id}/${local.homelab_tunnel_id}"
}

import {
  to = cloudflare_dns_record.public["pve"]
  id = "<ZONE_ID_QUOCDINH_DEV>/<RECORD_ID_PVE>"
}

import {
  to = cloudflare_dns_record.public["auth"]
  id = "<ZONE_ID_QUOCDINH_DEV>/<RECORD_ID_AUTH>"
}

import {
  to = cloudflare_dns_record.public["immich"]
  id = "<ZONE_ID_QUOCDINH_DEV>/<RECORD_ID_IMMICH>"
}

# Exists if Access was already enabled for pve with email OTP. Uncomment once you have the IDs.
# import {
#   to = cloudflare_zero_trust_access_identity_provider.otp
#   id = "accounts/${local.account_id}/<OTP_IDP_ID>"
# }
#
# import {
#   to = cloudflare_zero_trust_access_application.pve
#   id = "accounts/${local.account_id}/<PVE_APP_ID>"
# }
