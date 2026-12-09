---
sidebar_position: 11
title: 11. Tailscale & truy cập từ xa
---

# 11. Tailscale: vào homelab từ bất kỳ đâu

## Vấn đề

Cloudflare Tunnel giải quyết việc **public** service cho người khác dùng. Nhưng với việc quản trị của riêng mình (Proxmox, AP, router, database) thì không muốn public thêm gì cả. Mình cần một cách để máy tính cá nhân ở ngoài vẫn vào được mạng nhà như đang ngồi ở nhà, và gõ được `pve.home.lab`.

## Giải pháp: Tailscale subnet router

Tailscale tạo một mạng riêng (tailnet) dựa trên WireGuard giữa các máy đã đăng nhập. Một máy trong nhà làm **subnet router**, quảng bá các mạng LAN ra tailnet, nên máy ở xa đi được tới cả những thiết bị không cài Tailscale.

```mermaid
flowchart LR
  PC@{ device: "laptop", label: "<b>dinh-phungq</b><br/>Windows · 100.90.33.73" }
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    TS@{ device: "tailscale", label: "<b>tailscale</b> LXC<br/>10.10.50.40<br/>100.64.143.26" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>10.10.50.20" }
  end
  subgraph MAIN["WORK · 10.10.12.0/24"]
    DELL@{ device: "laptop", label: "<b>homelab-master</b><br/>Dell 5559 · 100.95.176.16" }
  end
  MT@{ device: "mikrotik", label: "<b>MikroTik</b><br/>DNS home.lab" }
  PC e1@-->|WireGuard| TS
  PC e2@-.->|WireGuard| DELL
  TS e3@--> CADDY
  TS e4@-->|DNS| MT
  e1@{ animate: true }
  e3@{ animate: true }
  class e1,e2 ePublic
  class e3,e4 eLab
  class LAB zLab
  class MAIN zMain
```

## Các máy trong tailnet

MagicDNS: bật, suffix `taila131e8.ts.net`.

| Máy | IP Tailscale | Vai trò |
|---|---|---|
| `dinh-phungq` | `100.90.33.73` | Máy Windows cá nhân |
| `homelab-master` | `100.95.176.16` | Dell 5559 (K3s worker, tên tailnet giữ tên cũ) |
| `tailscale` | `100.64.143.26` | LXC `10.10.50.40` trên Proxmox, subnet router |

**Subnet route** được quảng bá: `10.10.12.0/24` (WORK) và `10.10.50.0/24` (HOMELAB).

:::caution TODO
- Xác nhận máy nào quảng bá route nào (LXC quảng bá cả hai, hay Dell quảng bá `10.10.12.0/24`).
- Cách tạo LXC Tailscale (cấp `/dev/net/tun` cho LXC, bật IP forwarding) và lệnh `tailscale up --advertise-routes=...`.
- Bật **Use Tailscale subnets** trên máy Windows (Windows tự nhận route, Linux cần `--accept-routes`).
:::

:::warning Firewall và route `10.10.12.0/24`
Nếu LXC `10.10.50.40` quảng bá luôn `10.10.12.0/24` thì traffic đi từ HOMELAB vào WORK. Hiện các mạng còn thông nhau nên vẫn chạy. Khi bật [firewall](../reference/firewall-policy.md) chặn chiều này, cần rule ngoại lệ cho riêng `10.10.50.40`, hoặc để máy trong mạng Work (Dell) quảng bá route đó.
:::

## Split DNS cho `home.lab`

Trong Tailscale admin console, mục **DNS**, thêm nameserver với **Restrict to domain** `home.lab`:

| Domain | Nameserver |
|---|---|
| `home.lab` | `10.10.12.1` |
| `home.lab` | `10.10.50.1` |

Truy vấn `*.home.lab` từ máy cá nhân sẽ đi qua subnet router tới MikroTik, MikroTik trả về Caddy `10.10.50.20`. Các domain khác vẫn dùng DNS hệ thống (`8.8.8.8`).

```mermaid
sequenceDiagram
  autonumber
  participant P as 💻 dinh-phungq
  participant T as 🔒 Tailscale (100.100.100.100)
  participant M as 🧭 MikroTik 10.10.50.1
  participant C as 🌐 Caddy 10.10.50.20
  P->>T: pve.home.lab?
  T->>M: forward qua subnet route
  M-->>P: 10.10.50.20
  P->>C: https://pve.home.lab
  C-->>P: Proxmox UI
```

## Kiểm tra trên Windows

```powershell
tailscale status        # thấy đủ 3 máy, máy tailscale "active"
tailscale dns status    # Split DNS Routes phải có home.lab -> 10.10.12.1, 10.10.50.1
Resolve-DnsName pve.home.lab    # kết quả 10.10.50.20
```

:::tip `nslookup` báo `dns.google` là bình thường
Trên Windows, Tailscale đặt Split DNS bằng bảng NRPT của hệ điều hành. `nslookup` không đọc bảng này nên luôn hỏi thẳng DNS mặc định (`8.8.8.8`) và có thể báo không tìm thấy `pve.home.lab`. Dùng `Resolve-DnsName` (hoặc chỉ định server: `nslookup pve.home.lab 100.100.100.100`) để kiểm tra đúng.
:::

## So với các cách khác

| Cách | Dùng cho |
|---|---|
| **Cloudflare Tunnel** | Public service cho người khác dùng, có Cloudflare Access phía trước |
| **Tailscale** | Quản trị của riêng mình: Proxmox, AP, router, database |
| **SSH tunnel** | Khi chỉ cần nhanh một cổng, xem [chương 8](./postgresql.md) |
