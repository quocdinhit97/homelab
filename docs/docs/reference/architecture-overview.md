---
sidebar_position: 1
title: Sơ đồ tổng thể
---

# Sơ đồ tổng thể

## Network topology

```mermaid
flowchart TB
  NET@{ device: "internet", label: "<b>Internet</b>" }
  MT@{ device: "mikrotik:64", label: "<b>MikroTik</b><br/>Gateway · DNS<br/>Firewall" }

  subgraph FAM["GIA ĐÌNH · 192.168.4.0/24"]
    ZTE@{ device: "ap-zte", label: "<b>ZTE E1600</b><br/>192.168.4.3" }
    PHONE@{ device: "phone", label: "<b>Điện thoại</b>" }
    TV@{ device: "tv", label: "<b>TV</b>" }
  end

  subgraph MAIN["WORK / MAIN · 10.10.12.0/24"]
    ARUBA@{ device: "ap-aruba", label: "<b>Aruba 325</b><br/>10.10.12.3" }
    LAP@{ device: "laptop", label: "<b>Dell 5559</b><br/>K3s master<br/>10.10.12.50" }
  end

  subgraph IOT["IoT · 192.168.10.0/24"]
    CAM@{ device: "camera", label: "<b>Camera</b>" }
    SW@{ device: "lightswitch", label: "<b>Công tắc</b>" }
  end

  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    PVE@{ device: "proxmox:64", label: "<b>ThinkCentre</b><br/>Proxmox<br/>10.10.50.10" }
  end

  NET e1@<--> MT
  MT e2@--- FAM
  MT e3@--- MAIN
  MT e4@--- IOT
  MT e5@--- LAB

  e1@{ animate: true }
  class e1 eWan
  class e2 eFamily
  class e3 eMain
  class e4 eIot
  class e5 eLab
  class FAM zFamily
  class MAIN zMain
  class IOT zIot
  class LAB zLab
```

## Luồng request từ Internet

```mermaid
flowchart TB
  USER@{ device: "user", label: "<b>Người dùng</b>" }
  CF@{ device: "cloudflare:64", label: "<b>Cloudflare</b><br/>DNS · WAF · Access<br/>1 tunnel" }

  subgraph MAIN["WORK · 10.10.12.0/24"]
    CFD1@{ device: "cloudflared", label: "<b>cloudflared</b><br/>Dell 5559" }
    IMM@{ device: "immich", label: "<b>Immich</b><br/>10.10.12.50:2283" }
  end

  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    CFD2@{ device: "cloudflared", label: "<b>cloudflared</b><br/>LXC · 10.10.50.111" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>LXC · 10.10.50.20" }
    PVE@{ device: "proxmox", label: "<b>Proxmox</b><br/>10.10.50.10:8006" }
    KC@{ device: "keycloak", label: "<b>Keycloak</b><br/>LXC · 10.10.50.50" }
    PG@{ device: "postgresql", label: "<b>PostgreSQL</b><br/>LXC · 10.10.50.25" }

    subgraph K3S["K3s · dự kiến"]
      VIP@{ device: "metallb", label: "<b>MetalLB VIP</b><br/>10.10.50.200+" }
      GW@{ device: "traefik", label: "<b>Traefik</b><br/>Gateway API" }
      PODS@{ device: "kubernetes", label: "<b>Services</b><br/>→ Pods" }
    end
  end

  USER e1@-->|HTTPS| CF
  CF e2@-->|Tunnel| CFD2
  CF e9@-.->|Tunnel| CFD1
  CFD2 e3@-->|HTTP| CADDY
  CFD1 e10@-.->|HTTP| CADDY
  CADDY e4@--> PVE
  CADDY e11@--> KC
  CFD1 e12@-.-> IMM
  CADDY e5@--> VIP
  VIP e6@--> GW
  GW e7@--> PODS
  PODS e8@-.->|5432 · private| PG

  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  e6@{ animate: true }
  e7@{ animate: true }
  e11@{ animate: true }
  class e1,e2,e9 ePublic
  class e3,e4,e5,e11 eLab
  class e10,e12 eMain
  class e6,e7 eK8s
  class e8 eDb
  class MAIN zMain
  class LAB zLab
  class K3S zK8s
  class K3S zPlanned
```

Hai connector `cloudflared` (trên Dell và trong LXC) cùng chạy **một tunnel**, Cloudflare chia request cho cả hai. Đường đi của Immich còn TODO, xem [DNS records](./dns-records.md).

## Truy cập từ xa qua Tailscale

```mermaid
flowchart LR
  PC@{ device: "laptop", label: "<b>dinh-phungq</b><br/>Windows · Tailscale" }
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    TS@{ device: "tailscale", label: "<b>Tailscale</b><br/>LXC · 10.10.50.40<br/>subnet router" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>10.10.50.20" }
  end
  MT@{ device: "mikrotik", label: "<b>MikroTik</b><br/>DNS home.lab" }
  PC e1@-->|WireGuard| TS
  TS e2@-->|DNS| MT
  TS e3@-->|https://pve.home.lab| CADDY
  e1@{ animate: true }
  e3@{ animate: true }
  class e1 ePublic
  class e2,e3 eLab
  class LAB zLab
```

Chi tiết ở [chương 11](../journey/tailscale.md).

### Chú giải

| Màu | Ý nghĩa |
|---|---|
| <span style={{color: '#00ACC1'}}>■</span> Xanh ngọc | Mạng gia đình |
| <span style={{color: '#1E88E5'}}>■</span> Xanh dương | Mạng người dùng (WORK / MAIN) |
| <span style={{color: '#E53935'}}>■</span> Đỏ | IoT (không tin cậy) |
| <span style={{color: '#43A047'}}>■</span> Xanh lá | HOMELAB, hạ tầng |
| <span style={{color: '#F38020'}}>■</span> Cam | Traffic public qua Cloudflare, Tailscale |
| <span style={{color: '#7E57C2'}}>■</span> Tím | Kubernetes (viền đứt = dự kiến) |
| <span style={{color: '#336791'}}>■</span> Xanh đậm | Kết nối database |
| Nét đứt chạy | Hướng đi của request |

## Nguyên tắc thiết kế

- Tách mạng gia đình, người dùng, IoT và hạ tầng homelab. Đã chia subnet và VLAN, còn firewall chặn giữa các mạng **chưa bật** (🚧).
- Truy cập bằng domain, không dùng IP:port. Mọi `*.home.lab` và mọi hostname public đều đi qua Caddy.
- Publish ra Internet qua Cloudflare Tunnel, **không port-forward từ WAN**.
- Quản trị từ xa qua Tailscale, không public giao diện quản trị khi chưa có Cloudflare Access.
- **Không** public PostgreSQL `5432`.
- PostgreSQL độc lập với K3s.
