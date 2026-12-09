# Homelab architecture (tóm tắt)

Bản ghi nhớ ngắn về toàn bộ hệ thống, để đọc nhanh trước khi làm việc. Chi tiết nằm ở `docs/docs`.
Cập nhật lần cuối: 2026-12-09. Khi hệ thống thay đổi, sửa file này cùng lúc với tài liệu.

## Repo

Một repo duy nhất `github.com/quocdinhit97/homelab` (bắt đầu mới 2026-12-09, các repo cũ đã xóa).

| Thư mục | Nội dung |
|---|---|
| `docs/` | Web tài liệu toàn bộ hệ thống: site Docusaurus (vi mặc định, en ở `i18n/en`). `docs/journey` kể theo chương, `docs/reference` để tra cứu. Workflow `.github/workflows/deploy.yml` ở gốc repo build khi `docs/**` thay đổi và deploy lên `quocdinhit97.github.io/homelab/`. |
| `ops/` | Hạ tầng dưới dạng code, 3 lớp: `tofu/` (Proxmox, MikroTik, Cloudflare), `ansible/` (cài phần mềm trong máy), `kubernetes/` (Argo CD: `bootstrap/root-app.yaml` sync `applications/`, chart ở `apps/` và `platform/`, AppProject ở `projects/`). Chi tiết ở `ops/README.md`. |

Luật làm việc và kiến trúc: xem `CLAUDE.md`. Quy ước tài liệu: không dùng `--` hay `—` để ngăn ý; phần chưa có ghi `:::caution TODO`; 🚧 là chưa triển khai; không commit secret (dùng `<TUNNEL_TOKEN>`, `<PASSWORD>`).

## Mạng

```
Internet ─ VNPT modem (bridge) ─ PPPoE ─ MikroTik hEX RB750Gr3
  ether2  Gia đình  192.168.4.0/24   ZTE E1600 AP 192.168.4.3
  ether3  Work      10.10.12.0/24    Aruba IAP-325 10.10.12.3 (untagged)
          IoT       192.168.10.0/24  VLAN 10 trên ether3 (SSID IoT của Aruba)
  ether4  Homelab   10.10.50.0/24    ThinkCentre (dây)
  ether5  trống
```

- Gateway mỗi mạng là `.1`, DHCP pool `.100+` (Homelab `.100` đến `.199`), IP tĩnh `.2` đến `.99`.
- Firewall giữa các mạng: **CHƯA BẬT**. Hiện mọi mạng thông nhau. Không port-forward từ WAN.
- Thiết kế mục tiêu (🚧): chỉ Work được vào mạng khác và quản trị router; HOMELAB→WORK, IoT→*, Gia đình→* bị chặn.
- Khi bật phải mở ngoại lệ: Caddy→2 AP, Tailscale LXC→Work, cloudflared LXC→Immich, K3s VM↔Dell.

## Máy

| Máy | IP | Chạy gì |
|---|---|---|
| Dell Inspiron 5559 (i5, 16 GB, Ubuntu 24.04, Wi-Fi Work) | `10.10.12.50`, tailnet `homelab-master` | K3s **master**, Docker (Immich + Postgres riêng, ảnh trên SSD USB `/mnt/photos`; price-checker qua systemd timer 9:00), Tailscale, cloudflared |
| ThinkCentre M710q (Xeon E3-1225?, 32 GB, NVMe 256 + SSD 128), Proxmox VE | `10.10.50.10:8006` | Các LXC/VM bên dưới |
| PC Windows cá nhân | tailnet `dinh-phungq` | Tailscale, quản trị từ xa |

### Trên Proxmox (10.10.50.0/24)

| IP | Tên | Loại | Trạng thái |
|---|---|---|---|
| `.20` | Caddy | LXC | chạy, reverse proxy duy nhất |
| `.25` | PostgreSQL | LXC | chạy, chưa có data |
| `.30` | K3s | VM | trống, sẽ thành master |
| `.40` | Tailscale | LXC | subnet router |
| `.50` | Keycloak | LXC | chưa cấu hình, `:8080` |
| `.111` | cloudflared | LXC | connector thứ 2 của cùng tunnel |
| `.200+` | MetalLB pool | dự trữ | 🚧 |

Thứ tự boot: PostgreSQL → Caddy → cloudflared → Tailscale → Keycloak → K3s VM.

## Luồng truy cập

- **Nội bộ**: client hỏi DNS MikroTik, mọi `*.home.lab` → Caddy `10.10.50.20`, Caddy `tls internal` rồi proxy:
  `pve.home.lab` → `https://10.10.50.10:8006`, `aruba.home.lab` → `https://10.10.12.3:4343`, `zte.home.lab` → `https://192.168.4.3`.
  `postgres.home.lab` cần record riêng → `.25` (Caddy không proxy TCP 5432).
- **Public**: Internet → Cloudflare (domain `quocdinh.dev`) → 1 tunnel, 2 connector (Dell + LXC `.111`) → Caddy (site `http://`) → service.
  `pve.quocdinh.dev` → Proxmox (có Cloudflare Access), `auth.quocdinh.dev` → Keycloak `.50:8080` (gửi `X-Forwarded-*`), Immich và vài service test (hostname, route chưa ghi lại).
  Lưu ý: mọi origin phải tới được từ cả 2 connector; khi bật firewall, LXC `.111` sẽ không vào được Work.
- **Từ xa**: Tailscale, MagicDNS `taila131e8.ts.net`. Subnet route `10.10.12.0/24`, `10.10.50.0/24`. Split DNS `home.lab` → `10.10.12.1`, `10.10.50.1`.
  Tailnet: `dinh-phungq` 100.90.33.73, `homelab-master` 100.95.176.16, `tailscale` 100.64.143.26.
  Kiểm tra trên Windows bằng `Resolve-DnsName pve.home.lab` (nslookup bỏ qua Split DNS).

## Dữ liệu và backup

- Immich: ảnh trên SSD USB + DB trong Docker, **chưa có backup**. Rủi ro lớn nhất.
- Proxmox: chưa có backup job. NAS và UPS (+ NUT) chưa mua.

## Kế hoạch

1. Backup Immich (ảnh + DB), backup job Proxmox, test restore.
2. Bật firewall tách mạng kèm các ngoại lệ ở trên.
3. Chuẩn hóa service public, bỏ service test, tắt connector cloudflared trên Dell.
4. K3s: VM `.30` làm master, Dell thành worker (cần ngoại lệ nếu đã bật firewall). Traefik/Gateway API, MetalLB, `*.apps.quocdinh.dev`.
5. Cài lại Argo CD (bản cũ trên Dell sẽ xóa), trỏ vào `ops/`, OpenTofu cho VM/LXC/DNS.
6. Cấu hình Keycloak (SSO), mua UPS.

## Câu hỏi còn mở

- Máy nào quảng bá subnet route nào.
- Hostname public của Immich, đi qua Caddy hay thẳng vào laptop.
- Cấu hình DNS MikroTik thật (từng record hay regexp), upstream DNS.
- Model CPU chính xác, ổ nào chứa gì, phiên bản Proxmox/K3s, Argo CD đã cài chưa.
