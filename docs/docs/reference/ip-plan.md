---
sidebar_position: 2
title: IP plan
---

# IP plan

## Subnet

| Vùng | Subnet | Gateway | Interface MikroTik | DHCP pool |
|---|---|---|---|---|
| Gia đình | `192.168.4.0/24` | `192.168.4.1` | `ether2-family` | `.100` đến `.254` |
| WORK / MAIN | `10.10.12.0/24` | `10.10.12.1` | `ether3-aruba` (untagged) | `.100` đến `.254` |
| IoT | `192.168.10.0/24` | `192.168.10.1` | `vlan10-iot` (VLAN 10 trên `ether3`) | `.100` đến `.254` |
| HOMELAB | `10.10.50.0/24` | `10.10.50.1` | `ether4-homelab` | `.100` đến `.199` |

Dải `.2` đến `.99` của mỗi mạng dành cho IP tĩnh.

## Thiết bị mạng và máy trong mạng Work

| IP | Thiết bị | Ghi chú |
|---|---|---|
| `192.168.4.3` | ZTE E1600 (AP gia đình) | Static lease trên MikroTik |
| `10.10.12.3` | Aruba IAP-325 (AP Work + IoT) | Static lease trên MikroTik, trang quản trị `:4343` |
| `10.10.12.50` (dự kiến) | Dell Inspiron 5559 (laptop homelab) | K3s worker, Docker, Tailscale, cloudflared. 🚧 Hiện IP động, cần static lease |

## HOMELAB

| IP | Host | Loại | Trạng thái |
|---|---|---|---|
| `10.10.50.1` | MikroTik / Gateway | Router | ✅ |
| `10.10.50.10` | Proxmox host (ThinkCentre M710q) | Bare metal | ✅ |
| `10.10.50.20` | Caddy | LXC | ✅ |
| `10.10.50.25` | PostgreSQL | LXC | ✅ Chưa có data |
| `10.10.50.30` | K3s master (`k3s.home.lab`) | VM | ✅ Chưa có workload |
| `10.10.50.40` | Tailscale (subnet router) | LXC | ✅ |
| `10.10.50.50` | Keycloak | LXC | 🚧 Chưa cấu hình |
| `10.10.50.60` | GitHub Actions runner | LXC | 🚧 Dự kiến |
| `10.10.50.111` | cloudflared | LXC | ✅ |
| `10.10.50.200` | Traefik (VIP của K3s) | MetalLB | ✅ |
| `10.10.50.201` đến `.220` | MetalLB pool còn trống | Reserved | |

Infrastructure service dùng static IP hoặc DHCP reservation.

:::note cloudflared nằm ngoài quy ước
`10.10.50.111` không thuộc dải IP tĩnh `.2` đến `.99`, cũng không thuộc pool DHCP `.100` đến `.199`. Nếu muốn đồng bộ quy ước, có thể dời về một IP trong dải tĩnh.
:::

## Tailnet (Tailscale)

MagicDNS suffix: `taila131e8.ts.net`.

| IP Tailscale | Máy | Hệ điều hành | Vai trò |
|---|---|---|---|
| `100.90.33.73` | `dinh-phungq` | Windows | Máy tính cá nhân, truy cập homelab từ xa |
| `100.95.176.16` | `homelab-master` | Linux | Dell 5559 (K3s worker) |
| `100.64.143.26` | `tailscale` | Linux | LXC `10.10.50.40`, subnet router |

Chi tiết ở [chương 11](../journey/tailscale.md).
