# Look up zone IDs by domain name, so code can say "quocdinh.dev" instead of a long ID.

locals {
  zone_names = toset(["quocdinh.dev", "vivu.dev"])
}

data "cloudflare_zone" "this" {
  for_each = local.zone_names

  filter = {
    name = each.value
  }
}
