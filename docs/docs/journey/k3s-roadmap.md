---
sidebar_position: 10
title: 10. K3s & tự động hóa
---

# 10. K3s và tự động hóa

## Hiện tại: K3s trên laptop cũ

K3s đã được cài và đang chạy trên **Dell 5559** (Ubuntu, `homelab-master`), laptop đang là **node master**, dùng để học Kubernetes và chạy thử workload trước khi đưa lên hạ tầng chính.

## Kế hoạch: đổi vai master và worker

Trên Proxmox đã tạo sẵn VM **K3s `10.10.50.30`**, hiện chưa cài gì. Mục tiêu là VM này làm **master**, còn Dell lùi về làm **worker**. Master nằm trên máy cắm dây, có Start at boot, ổn định hơn laptop chạy Wi-Fi.

```mermaid
flowchart LR
  subgraph NOW["Hiện tại"]
    D1@{ device: "laptop", label: "<b>Dell 5559</b><br/>master" }
  end
  subgraph NEXT["Mục tiêu"]
    VM@{ device: "k3s", label: "<b>VM 10.10.50.30</b><br/>master" }
    D2@{ device: "laptop", label: "<b>Dell 5559</b><br/>worker" }
    VM e2@--- D2
  end
  NOW e1@-.->|chuyển| NEXT
  class e1 eLab
  class e2 eK8s
  class NOW zMain
  class NEXT zK8s
  class NEXT zPlanned
```

:::warning Worker ở mạng Work, master ở HOMELAB
Worker phải gọi được master (`6443`) và các node phải nói chuyện được với nhau (flannel VXLAN `8472/udp`, kubelet `10250`). Hiện các mạng còn thông nhau nên chưa vướng gì. Khi bật firewall chặn HOMELAB đi vào WORK, cần mở rule riêng giữa `10.10.50.30` và `10.10.12.50`, hoặc cắm dây cho Dell vào mạng HOMELAB.
:::

:::caution TODO
Phiên bản K3s, cách cài, các workload đang chạy, Argo CD đã cài chưa.
:::

## Sắp tới: OpenTofu và Argo CD

```mermaid
flowchart LR
  GIT@{ device: "git", label: "<b>Git repo</b>" }
  TOFU@{ device: "opentofu", label: "<b>OpenTofu</b><br/>hạ tầng" }
  ARGO@{ device: "argocd", label: "<b>Argo CD</b><br/>ứng dụng" }
  subgraph LAB["Homelab"]
    PVE@{ device: "proxmox", label: "<b>Proxmox</b><br/>VM · LXC" }
    K3S@{ device: "k3s", label: "<b>K3s</b><br/>laptop cũ" }
  end
  GIT e1@--> TOFU
  GIT e2@--> ARGO
  TOFU e3@-->|tạo / sửa| PVE
  ARGO e4@-->|sync| K3S
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class e1,e2 eWan
  class e3 eLab
  class e4 eK8s
  class LAB zLab
```

- **OpenTofu**: khai báo VM, LXC và DNS bằng code thay vì bấm tay trên giao diện Proxmox.
- **Argo CD**: chạy trong K3s, tự động đồng bộ ứng dụng từ Git lên cluster (GitOps). Thư mục `ops/kubernetes/` trong repo `homelab` đã có sẵn app-of-apps (`bootstrap/root-app.yaml`) và chart mẫu `nginx-demo` (`nginx-demo.apps.quocdinh.dev`).

## Kiến trúc mục tiêu

## Nguyên tắc

Caddy **không** biết Pod IP. Caddy chỉ forward tới **một VIP** của K3s; routing bên trong cluster do Traefik/Gateway API lo.

```mermaid
flowchart TB
  CF@{ device: "cloudflare", label: "<b>Cloudflare</b>" }
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b>" }
    CADDY@{ device: "caddy:64", label: "<b>Caddy</b> · edge" }
    PVE@{ device: "proxmox", label: "<b>Proxmox</b>" }
    subgraph K3S["K3s cluster · dự kiến"]
      VIP@{ device: "metallb", label: "<b>MetalLB VIP</b><br/>10.10.50.200+" }
      GW@{ device: "traefik", label: "<b>Traefik</b><br/>Gateway API" }
      S1@{ device: "kubernetes", label: "<b>app1</b><br/>Service → Pods" }
      S2@{ device: "kubernetes", label: "<b>app2</b><br/>Service → Pods" }
      S3@{ device: "kubernetes", label: "<b>app3</b><br/>Service → Pods" }
    end
  end
  CF e1@--> CFD
  CFD e2@--> CADDY
  CADDY e3@--> PVE
  CADDY e4@--> VIP
  VIP e5@--> GW
  GW e6@--> S1
  GW e7@--> S2
  GW e8@--> S3
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  e6@{ animate: true }
  e7@{ animate: true }
  e8@{ animate: true }
  class e1 ePublic
  class e2,e3,e4 eLab
  class e5,e6,e7,e8 eK8s
  class LAB zLab
  class K3S zK8s
  class K3S zPlanned
```

| Domain | Đường đi |
|---|---|
| `pve.quocdinh.dev` | Caddy → Proxmox |
| `api.apps.quocdinh.dev` | Caddy → K3s Gateway |
| `grafana.apps.quocdinh.dev` | Caddy → K3s Gateway |

## Còn Kong thì sao?

Chỉ thêm Kong khi thật sự cần tính năng riêng của API gateway: JWT/API key, rate limiting, request transformation, centralized API policy. Không cần thay Caddy bằng Kong từ đầu.
