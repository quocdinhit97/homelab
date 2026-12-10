# One proxied (orange cloud) CNAME per public service, pointing at the old tunnel.
# Records for K3s apps are managed by external-dns and must NOT be declared here.

resource "cloudflare_dns_record" "public" {
  for_each = local.public_services

  zone_id = data.cloudflare_zone.this[each.value.zone].id
  name    = each.value.hostname
  type    = "CNAME"
  content = "${local.homelab_tunnel_id}.cfargotunnel.com"
  proxied = true
  ttl     = 1 # 1 = Auto, required when proxied
}
