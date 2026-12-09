---
sidebar_position: 4
title: 4. Cloudflare Tunnel
---

# 4. Cloudflare Tunnel: public không cần port-forward

## Vấn đề

Muốn truy cập một số service từ bên ngoài, nhưng **không** muốn mở port trên WAN.

## Thử đầu tiên: connector chạy trên laptop

```mermaid
flowchart LR
  CF@{ device: "cloudflare", label: "<b>Cloudflare</b>" }
  subgraph MAIN["MAIN · Wi-Fi"]
    LAP@{ device: "laptop", label: "<b>Laptop Ubuntu</b><br/>cloudflared" }
  end
  subgraph LAB["HOMELAB"]
    CADDY@{ device: "caddy", label: "<b>Caddy</b>" }
  end
  CF e1@--> LAP
  LAP e2@--> CADDY
  e1@{ animate: true }
  e2@{ animate: true }
  class e1 ePublic
  class e2 eMain
  class MAIN zMain
  class LAB zLab
```

Nhược điểm: laptop sleep, tắt máy hoặc rớt Wi-Fi thì tunnel chết theo.

## Đưa connector lên ThinkCentre

Connector nên chạy ở nơi luôn bật và cắm dây. Một LXC nhỏ trên Proxmox là chỗ hợp lý.

`cloudflared` LXC: **`10.10.50.111`**, nằm cùng subnet HOMELAB với Caddy, đi bằng dây Ethernet.

```mermaid
flowchart LR
  USER@{ device: "user", label: "<b>Người dùng</b>" }
  CF@{ device: "cloudflare:64", label: "<b>Cloudflare</b><br/>TLS · Access" }
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b><br/>10.10.50.111" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>10.10.50.20" }
    PVE@{ device: "proxmox", label: "<b>Proxmox</b><br/>:8006" }
  end
  USER e1@-->|HTTPS| CF
  CF e2@-->|tunnel| CFD
  CFD e3@-->|HTTP| CADDY
  CADDY e4@--> PVE
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class e1,e2 ePublic
  class e3,e4 eLab
  class LAB zLab
```

:::info Tunnel là kết nối outbound
`cloudflared` chủ động mở kết nối **ra** Cloudflare, nên MikroTik không cần mở port inbound nào. Request từ người dùng đi ngược lại qua chính kết nối đó.
:::

:::info HTTP giữa cloudflared và Caddy
HTTPS public được Cloudflare terminate ở edge. Đoạn cloudflared → Caddy đi HTTP trong subnet HOMELAB, nên site block public ở Caddy có thể là `http://`.
:::

## Hai connector, một tunnel

Một tunnel có thể có nhiều connector cùng chạy bằng một token. Cloudflare coi chúng là các đường dự phòng của nhau: một connector chết, request đi qua connector còn lại. Đó cũng là cách chuyển connector sang máy mới mà không gián đoạn. Lúc này cả hai đang cùng chạy:

| Connector | Máy | Mạng |
|---|---|---|
| `cloudflared` | Dell 5559 | WORK `10.10.12.50` |
| `cloudflared` | LXC trên ThinkCentre | HOMELAB `10.10.50.111` |

Đường đi chuẩn cho mọi service public: Internet → Cloudflare → tunnel → cloudflared → **Caddy** → service. Hostname đang public: `pve.quocdinh.dev`, `auth.quocdinh.dev`, Immich và vài service test. Danh sách đầy đủ ở [DNS records](../reference/dns-records.md).

:::warning Hai connector phải đến được cùng một origin
Khi một tunnel có nhiều connector, Cloudflare gửi request tới connector nào đang gần và khỏe, không theo hostname. Vì vậy mọi origin phải đến được từ **cả hai** connector.

Hiện các mạng còn thông nhau nên connector `10.10.50.111` vẫn gọi được service trên laptop (`10.10.12.50`, ví dụ Immich). Khi bật firewall chặn HOMELAB đi vào WORK, request rơi vào connector LXC sẽ lỗi 502 lúc có lúc không. Trước khi bật firewall, hãy mở rule riêng cho `10.10.50.111 → 10.10.12.50:2283` hoặc tắt connector trên laptop.
:::

:::caution TODO
Chuẩn hóa lại danh sách service public, bỏ các service test không cần. Sau đó tắt connector trên laptop:

1. Kiểm tra trên dashboard rằng connector LXC healthy.
2. Đảm bảo mọi origin đều đến được từ LXC.
3. Stop/disable connector trên laptop.
:::

```bash
# TODO: lệnh cài cloudflared trong LXC
sudo cloudflared service install <TUNNEL_TOKEN>
```

:::danger Không commit token
`<TUNNEL_TOKEN>` là secret. Không đưa nó vào repo này.
:::

## Một tunnel, nhiều hostname

```mermaid
flowchart LR
  A["pve.quocdinh.dev"]
  B["auth.quocdinh.dev"]
  D["immich, test..."]
  T@{ device: "cloudflared", label: "<b>Tunnel</b>" }
  C@{ device: "caddy", label: "<b>Caddy</b><br/>10.10.50.20" }
  A e1@--> T
  B e2@--> T
  D e3@--> T
  T e4@--> C
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class A,B,D nPublic
  class e1,e2,e3 ePublic
  class e4 eLab
```

:::warning Cloudflare Access
Với management UI như Proxmox, **luôn** đặt Cloudflare Access phía trước.
:::

:::caution TODO
Cấu hình Access policy (email OTP / Google...) và ảnh chụp dashboard.
:::
