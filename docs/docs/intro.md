---
sidebar_position: 1
title: Tổng quan
slug: /intro
---

# Tổng quan homelab

Trang này cho bạn thấy toàn cảnh những gì mình đang có: thiết bị nào, nối với nhau ra sao và mỗi máy đang chạy gì. Các chương trong phần [Hành trình](./journey/starting-point.md) sẽ kể lại từng bước để đi đến trạng thái này.

:::note Trạng thái
Homelab vẫn đang được hoàn thiện. Những chỗ có nhãn **🚧** là phần mình chưa triển khai, còn **TODO** là thông tin mình sẽ bổ sung sau.
:::

## 1. Phần cứng và cách kết nối

```mermaid
flowchart TB
  NET@{ device: "internet", label: "<b>Internet</b>" }
  VNPT@{ device: "vnpt", label: "<b>Modem VNPT</b><br/>Bridge mode" }
  MT@{ device: "mikrotik:72", label: "<b>MikroTik hEX</b><br/>RB750Gr3" }
  ARUBA@{ device: "ap-aruba", label: "<b>Aruba 325</b><br/>AP · 2 SSID" }

  subgraph FAM["GIA ĐÌNH · 192.168.4.0/24"]
    ZTE@{ device: "ap-zte", label: "<b>ZTE E1600</b><br/>Wi-Fi 6" }
    PHONE@{ device: "phone", label: "<b>Điện thoại</b>" }
    TV@{ device: "tv", label: "<b>TV</b>" }
  end

  subgraph WORK["WORK · 10.10.12.0/24"]
    LAP@{ device: "laptop", label: "<b>Dell 5559</b><br/>Ubuntu · K3s worker" }
  end

  subgraph IOT["IoT · 192.168.10.0/24"]
    CAM@{ device: "camera", label: "<b>Camera</b>" }
    SW@{ device: "lightswitch", label: "<b>Công tắc Wi-Fi</b>" }
  end

  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    M710@{ device: "thinkcentre:72", label: "<b>ThinkCentre M710q</b><br/>Proxmox" }
  end

  NET e1@<--> VNPT
  VNPT e2@<-->|PPPoE| MT
  MT e3@---|ether2| ZTE
  MT e4@---|ether3 · trunk VLAN| ARUBA
  MT e5@---|ether4| M710
  ZTE -.- PHONE
  ZTE -.- TV
  ARUBA e6@-.-|SSID Work| LAP
  ARUBA e7@-.-|SSID IoT| CAM
  ARUBA e8@-.- SW

  e1@{ animate: true }
  e2@{ animate: true }
  class e1,e2 eWan
  class e3 eFamily
  class e4 eWan
  class e5 eLab
  class e6 eMain
  class e7,e8 eIot
  class FAM zFamily
  class WORK zMain
  class IOT zIot
  class LAB zLab
```

Toàn bộ "bộ não" của mạng nằm ở con **MikroTik**. Lý do chọn thiết bị và cấu hình chi tiết ở [chương 2](./journey/network-segmentation.mdx). Modem VNPT chỉ còn làm nhiệm vụ chuyển tín hiệu quang thành Ethernet, mọi thứ còn lại do MikroTik xử lý rồi chia ra từng cổng.

| Thiết bị | Vai trò | Kết nối |
|---|---|---|
| **Modem VNPT** | Chuyển sang bridge mode, chỉ còn làm ONT | Cáp quang vào, Ethernet ra MikroTik |
| **MikroTik hEX RB750Gr3** | Router chính: PPPoE, DHCP, VLAN, firewall, DNS nội bộ | `ether1` nhận Internet từ modem |
| **ZTE E1600** | Access point Wi-Fi 6 cho gia đình | `ether2` |
| **Aruba 325** | Access point phát 2 SSID: Work và IoT | `ether3`, Work untagged + IoT VLAN 10 |
| **ThinkCentre M710q** | Máy homelab chính, chạy Proxmox | `ether4`, cắm dây |
| **Dell Inspiron 5559** | Laptop homelab đầu tiên, K3s worker | Wi-Fi Work qua Aruba, IP động (dự kiến cố định `10.10.12.50`) |
| **Máy tính cá nhân** | Quản trị homelab từ xa qua Tailscale | Bất kỳ đâu có Internet |

Hai AP dùng IP tĩnh do MikroTik cấp cố định: ZTE `192.168.4.3`, Aruba `10.10.12.3`.

### Các mạng

| Mạng | Subnet | Phát qua | Dùng cho |
|---|---|---|---|
| <span style={{color: '#00ACC1'}}>■</span> Gia đình | `192.168.4.0/24` | ZTE E1600 | Điện thoại, TV, thiết bị của người nhà |
| <span style={{color: '#1E88E5'}}>■</span> Work | `10.10.12.0/24` | Aruba 325 | Công việc của mình, laptop homelab Dell 5559 |
| <span style={{color: '#E53935'}}>■</span> IoT | `192.168.10.0/24` | Aruba 325 | Camera, công tắc Wi-Fi |
| <span style={{color: '#43A047'}}>■</span> Homelab | `10.10.50.0/24` | `ether4` (dây) | ThinkCentre M710q và các VM/LXC |

### MikroTik làm những gì

| Chức năng | Mô tả ngắn |
|---|---|
| **PPPoE** | Quay số với VNPT để lấy Internet (vì modem đã ở bridge mode) |
| **DHCP** | Cấp IP cho từng mạng, giữ IP cố định cho AP và server |
| **VLAN** | Tách Work và IoT dù cùng phát từ một AP Aruba |
| **Firewall** | 🚧 Dự kiến chặn IoT và gia đình đi vào mạng Work, Homelab. **Hiện chưa bật**, các mạng vẫn thông nhau. Chi tiết ở [Firewall policy](./reference/firewall-policy.md) |
| **DNS nội bộ** | Mọi tên `*.home.lab` trỏ về Caddy `10.10.50.20`. Chi tiết ở [chương 6](./journey/internal-dns.md) |

## 2. Hai máy chạy homelab

```mermaid
flowchart LR
  subgraph OLD["Dell 5559 · Ubuntu · Wi-Fi Work"]
    direction TB
    UB@{ device: "ubuntu:64", label: "<b>Ubuntu</b>" }
    DK@{ device: "docker", label: "<b>Docker</b><br/>Immich · price-checker" }
    K3@{ device: "k3s", label: "<b>K3s</b><br/>worker" }
    CFD2@{ device: "cloudflared", label: "<b>cloudflared</b>" }
    TS2@{ device: "tailscale", label: "<b>Tailscale</b>" }
    UB --> DK
    UB --> K3
    UB --> CFD2
    UB --> TS2
  end
  subgraph NEW["ThinkCentre M710q · Proxmox · dây LAN · 10.10.50.10"]
    direction TB
    PVE@{ device: "proxmox:64", label: "<b>Proxmox VE</b>" }
    LXC@{ device: "lxc", label: "<b>5 LXC</b>" }
    VM@{ device: "vm", label: "<b>1 VM</b><br/>K3s" }
    PVE --> LXC
    PVE --> VM
  end
  OLD e1@-.->|chuyển dần| NEW
  class e1 eLab
  class OLD zMain
  class NEW zLab
```

| | Dell Inspiron 5559 | ThinkCentre M710q |
|---|---|---|
| **Giai đoạn** | Homelab đầu tiên | Homelab chính, mua sau |
| **Hệ điều hành** | Ubuntu Server 24.04 | Proxmox VE |
| **Kết nối** | Wi-Fi Work (IP động, TODO static lease) | Dây LAN vào MikroTik (`10.10.50.10`) |
| **Đang chạy** | K3s worker (`dell-worker`), Docker (Immich, price-checker), Tailscale, cloudflared | 5 LXC và 1 VM (chi tiết bên dưới) |
| **Điểm yếu** | Phụ thuộc Wi-Fi, pin, chế độ sleep | Chưa có UPS |

### Dell Inspiron 5559

Đây là nơi mình bắt đầu: một chiếc **Dell Inspiron 15 5559** (Core i5, 16 GB RAM) không còn dùng, cài **Ubuntu Server**, chạy **Docker** cho Immich (kèm PostgreSQL riêng của Immich), service kiểm tra giá hằng ngày và các dự án cá nhân, cộng thêm một ổ SSD 256 GB gắn qua USB để lưu ảnh. Sau đó laptop còn chạy **K3s** (trước là master, nay là worker `dell-worker`) để học Kubernetes, một connector **cloudflared** để public service ra Internet và **Tailscale** (tên máy trong tailnet: `homelab-master`). Chi tiết ở [chương 3](./journey/old-laptop.mdx).

### ThinkCentre M710q

Khi nhu cầu lớn dần, laptop bắt đầu bộc lộ giới hạn: Wi-Fi chập chờn, máy tự sleep, khó mở rộng. Mình mua thêm một mini PC **Lenovo ThinkCentre M710q**, cài **Proxmox VE** và chia thành các LXC, VM nhỏ, mỗi cái làm một việc. Lý do chọn máy này nằm ở [chương 5](./journey/mini-pc-proxmox.mdx).

### Máy tính cá nhân

Máy Windows cá nhân (`dinh-phungq`) cài **Tailscale** để vào homelab khi ở ngoài, gọi được các domain như `pve.home.lab`. Chi tiết ở [chương 11](./journey/tailscale.md).

## 3. Bên trong ThinkCentre M710q

| Thành phần | Thông số |
|---|---|
| **CPU** | Intel Xeon E3-1225 |
| **RAM** | 32 GB |
| **Ổ 1** | NVMe 256 GB |
| **Ổ 2** | SSD 128 GB |
| **Hypervisor** | Proxmox VE |
| **IP host** | `10.10.50.10` |

:::caution TODO
- Ổ nào chứa Proxmox, ổ nào chứa disk của VM/LXC, phiên bản Proxmox.
- Kiểm tra lại model CPU chính xác (v5 hay v6): M710q dùng chipset B250, thường không hỗ trợ dòng Xeon E3.
:::

```mermaid
flowchart LR
  CF@{ device: "cloudflare", label: "<b>Cloudflare</b>" }
  TSN@{ device: "tailscale", label: "<b>Tailnet</b>" }
  subgraph HOST["ThinkCentre M710q · Proxmox VE · 10.10.50.10"]
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b><br/>LXC · .111" }
    TS@{ device: "tailscale", label: "<b>Tailscale</b><br/>LXC · .40" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>LXC · .20" }
    UI@{ device: "proxmox", label: "<b>Proxmox UI</b><br/>:8006" }
    KC@{ device: "keycloak", label: "<b>Keycloak</b><br/>LXC · .50" }
    VM1@{ device: "k3s", label: "<b>K3s master</b><br/>VM · .30" }
    PG@{ device: "postgresql", label: "<b>PostgreSQL</b><br/>LXC · .25" }
  end
  CF e1@-->|Tunnel| CFD
  TSN e6@-->|subnet route| TS
  CFD e2@--> CADDY
  TS e7@--> CADDY
  CADDY e3@--> UI
  CADDY e4@--> KC
  VM1 e5@-.->|5432| PG
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e6@{ animate: true }
  e7@{ animate: true }
  class e1,e6 ePublic
  class e2,e3,e4,e7 eLab
  class e5 eDb
  class HOST zLab
```

### Các service đang chạy

| Service | Loại | Địa chỉ | Vai trò | Trạng thái | Đọc thêm |
|---|---|---|---|---|---|
| **Proxmox VE** | Host | `10.10.50.10:8006` · `pve.home.lab` · `pve.quocdinh.dev` | Quản lý toàn bộ VM, LXC | ✅ | [Chương 5](./journey/mini-pc-proxmox.mdx) |
| **Caddy** | LXC | `10.10.50.20` | Reverse proxy, cửa vào chung cho mọi service | ✅ | [Chương 7](./journey/caddy-reverse-proxy.md) |
| **PostgreSQL** | LXC | `10.10.50.25:5432` | Database dùng chung, mỗi app một DB và role | ✅ Chưa có data | [Chương 8](./journey/postgresql.md) |
| **K3s** | VM | `10.10.50.30` · `k3s.home.lab:6443` | K3s server (master), Dell là worker | ✅ Chưa có workload | [Chương 10](./journey/k3s-roadmap.md) |
| **Tailscale** | LXC | `10.10.50.40` | Subnet router cho `10.10.12.0/24` và `10.10.50.0/24` | ✅ | [Chương 11](./journey/tailscale.md) |
| **Keycloak** | LXC | `10.10.50.50:8080` · `auth.quocdinh.dev` | Đăng nhập tập trung (SSO) | 🚧 Chưa cấu hình | TODO |
| **cloudflared** | LXC | `10.10.50.111` | Cloudflare Tunnel, chung tunnel với connector trên Dell | ✅ | [Chương 4](./journey/cloudflare-tunnel.md) |

Thứ tự khởi động khi có điện lại: PostgreSQL, Caddy, cloudflared, Tailscale, Keycloak rồi tới VM K3s. Lý do nằm ở [chương 5](./journey/mini-pc-proxmox.mdx#tự-phục-hồi-khi-mất-điện).

:::caution TODO
Cấu hình Keycloak: dùng database nào (PostgreSQL `.25` hay database riêng), realm, client cho Proxmox và các service.
:::

## Cách đọc tài liệu

- **[Hành trình](./journey/starting-point.md)**: đọc theo thứ tự, mỗi chương là một giai đoạn và trả lời ba câu hỏi: vấn đề lúc đó là gì, vì sao chọn giải pháp này, và làm như thế nào.
- **[Tham khảo](./reference/architecture-overview.md)**: sơ đồ tổng thể, IP plan, firewall, DNS records và danh sách thiết bị, dùng khi cần tra cứu.
