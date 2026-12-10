# Ingress config of the old tunnel. It was created in the dashboard, so it is remote-managed:
# the connectors (LXC .111, Dell) download this config from Cloudflare.
# Once OpenTofu manages it, dashboard edits are overwritten by the next apply.

resource "cloudflare_zero_trust_tunnel_cloudflared_config" "homelab" {
  account_id = local.account_id
  tunnel_id  = local.homelab_tunnel_id

  config = {
    ingress = concat(
      [
        for name, svc in local.public_services : {
          hostname = svc.hostname
          service  = svc.origin
        }
      ],
      # The last rule must have no hostname: unknown names get a 404
      [{ service = "http_status:404" }]
    )
  }
}
