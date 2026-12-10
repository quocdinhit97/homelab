# Non-secret values of the Cloudflare account.
# Account ID and tunnel ID are not secrets (the tunnel ID is public in every CNAME).

locals {
  account_id = "<ACCOUNT_ID>"         # Dashboard → any domain page → right column "Account ID"
  team_name  = "<TEAM_NAME>"          # Zero Trust → Settings → Custom pages: <TEAM_NAME>.cloudflareaccess.com

  # Old tunnel (remote-managed, connectors on LXC .111 and the Dell). Serves services OUTSIDE K3s.
  # The homelab-k3s tunnel is not here: its config lives in ops/kubernetes/platform/cloudflared.
  homelab_tunnel_id = "<OLD_TUNNEL_ID>"

  caddy = "http://10.10.50.20:80"

  # Public services behind the old tunnel. One entry here = one DNS record + one tunnel route.
  #   zone   : domain that holds the hostname
  #   origin : where cloudflared forwards the request
  public_services = {
    pve = {
      hostname = "pve.quocdinh.dev"
      zone     = "quocdinh.dev"
      origin   = local.caddy
    }
    auth = {
      hostname = "auth.quocdinh.dev"
      zone     = "quocdinh.dev"
      origin   = local.caddy
    }
    immich = {
      hostname = "<IMMICH_HOST>"            # e.g. photos.quocdinh.dev, confirm with tofu plan after import
      zone     = "quocdinh.dev"
      origin   = "http://<DELL_IP>:2283"    # Immich on the Dell's Docker, not behind Caddy yet
    }
  }

  # Keycloak: homelab realm, used as the identity provider (IdP) for Cloudflare Access
  keycloak_oidc = "https://auth.quocdinh.dev/realms/homelab/protocol/openid-connect"
}
