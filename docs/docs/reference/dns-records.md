---
sidebar_position: 4
title: DNS records
---

# DNS records

## Nội bộ (MikroTik static DNS)

Mọi tên `*.home.lab` đều trỏ về **Caddy `10.10.50.20`**. Caddy dựa vào hostname để chuyển tiếp tới đúng service, và cấp HTTPS bằng CA nội bộ (`tls internal`).

| Hostname | Trỏ tới | Caddy chuyển tới |
|---|---|---|
| `pve.home.lab` | `10.10.50.20` | Proxmox `https://10.10.50.10:8006` |
| `aruba.home.lab` | `10.10.50.20` | Aruba Instant `https://10.10.12.3:4343` |
| `zte.home.lab` | `10.10.50.20` | ZTE E1600 `https://192.168.4.3` |
| `auth.home.lab` | `10.10.50.20` | Keycloak `http://10.10.50.50:8080` |
| `*.apps.home.lab` | `10.10.50.20` | Traefik `10.10.50.200` (ứng dụng trong K3s) |
| `argocd.home.lab` | `10.10.50.20` | Traefik `10.10.50.200` → Argo CD |
| `postgres.home.lab` | `10.10.50.20` | Không có, xem cảnh báo bên dưới |
| `k3s.home.lab` | Cần `10.10.50.30` | Không qua Caddy, API server `6443`. 🚧 TODO tạo record riêng |

:::warning `postgres.home.lab` qua Caddy không dùng được cho `5432`
Caddy chỉ proxy HTTP/HTTPS, không chuyển tiếp TCP `5432`. Nếu `postgres.home.lab` cũng trỏ về Caddy thì client database sẽ không kết nối được. Nên tạo riêng một record `postgres.home.lab → 10.10.50.25`, record cụ thể được ưu tiên hơn wildcard.
:::

:::caution TODO
Ghi lại cách đặt record trên MikroTik: từng record riêng hay một record dạng regexp cho `*.home.lab`.
:::

Máy ở xa đi qua Tailscale cũng phân giải `home.lab` bằng MikroTik nhờ Split DNS, xem [chương 11](../journey/tailscale.md).

## Public (Cloudflare Tunnel)

Mọi hostname public đều đi theo đường: Internet → Cloudflare → tunnel → cloudflared → Caddy `10.10.50.20` → service.

| Hostname | Caddy chuyển tới | Access |
|---|---|---|
| `pve.quocdinh.dev` | Proxmox `https://10.10.50.10:8006` | ✅ Bắt buộc |
| `auth.quocdinh.dev` | Keycloak `10.10.50.50:8080` | 🚧 Keycloak chưa cấu hình |
| Immich | Laptop `10.10.12.50:2283` | TODO |
| Các service test | TODO | TODO |

:::caution TODO
Hostname public của Immich và danh sách service test, dự định giữ hay bỏ. Caddyfile hiện tại chưa có site block cho Immich, cần xác nhận Immich đi qua Caddy hay tunnel trỏ thẳng vào laptop.
:::

## Public cho app trong K3s (external-dns)

App trong K3s **không** đi qua Caddy và tunnel cũ. external-dns tạo record tự động từ host trong Ingress, xem [chương 15](../journey/public-apps-gitops.md).

| Hostname | Record | Trỏ tới | Quản lý bởi |
|---|---|---|---|
| `<app>.quocdinh.dev`, `<app>.vivu.dev` | CNAME (proxied) + TXT owner `homelab-k3s` | `<TUNNEL_ID>.cfargotunnel.com` (tunnel `homelab-k3s`) | external-dns |
| `nginx-demo.quocdinh.dev` | CNAME | tunnel `homelab-k3s` → Traefik → nginx-demo | external-dns |

Tên public chỉ một cấp (`app.quocdinh.dev`), vì chứng chỉ Universal SSL không phủ `app.apps.quocdinh.dev`.
