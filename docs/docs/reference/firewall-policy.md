---
sidebar_position: 3
title: Firewall policy
---

# Firewall policy

:::warning Hiện trạng: chưa áp dụng
Các rule chặn giữa các mạng **chưa được bật**. Hiện tại mọi mạng (Gia đình, Work, IoT, Homelab) đều nhìn thấy và truy cập được lẫn nhau. Bảng dưới đây là thiết kế mục tiêu.
:::

| Từ | Đến | Hành động | Ghi chú |
|---|---|---|---|
| Mọi mạng | Internet | ✅ Allow | |
| WORK | HOMELAB, IoT, Gia đình | ✅ Allow | Quản trị, điều khiển thiết bị |
| WORK | Router (WinBox, SSH) | ✅ Allow | Chỉ Work được quản trị router |
| Mọi mạng | Router (DNS, DHCP) | ✅ Allow | |
| HOMELAB | WORK | ⛔ Deny | Chỉ mở khi cần, xem các ngoại lệ bên dưới |
| IoT | WORK, HOMELAB, Gia đình | ⛔ Deny | Trừ service cụ thể nếu thật sự cần |
| Gia đình | WORK, HOMELAB, IoT | ⛔ Deny | |
| WAN | Mọi mạng | ⛔ Deny | Không port-forward |
| WAN | PostgreSQL `5432` | ⛔ Never | |
| WAN | Proxmox `8006` | ⛔ Never | Truy cập từ ngoài qua Cloudflare Tunnel |

## Ngoại lệ cần mở khi bật firewall

Hiện mọi mạng thông nhau nên các luồng dưới đây đang chạy bình thường. Khi bật các rule chặn ở trên, phải thêm rule `accept` cho từng luồng này **trước** rule drop, nếu không chúng sẽ hỏng:

| Từ | Đến | Lý do |
|---|---|---|
| Caddy `10.10.50.20` | Aruba `10.10.12.3:4343`, ZTE `192.168.4.3:443` | `aruba.home.lab`, `zte.home.lab` |
| Tailscale `10.10.50.40` | WORK `10.10.12.0/24` | Subnet route `10.10.12.0/24` |
| cloudflared `10.10.50.111` | Immich `10.10.12.50:2283` | Nếu tunnel trỏ thẳng Immich |
| K3s master `10.10.50.30` ↔ Dell (worker) | `6443/tcp`, `8472/udp`, `10250/tcp` | API server, Flannel VXLAN, kubelet |

Rule MikroTik đầy đủ nằm ở [chương 2, bước 9](../journey/network-segmentation.mdx#bước-9-firewall).

:::caution TODO
Export rule MikroTik tương ứng (`/ip firewall filter export`), đã ẩn thông tin nhạy cảm.
:::
