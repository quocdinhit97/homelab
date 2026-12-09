---
sidebar_position: 10
title: 10. K3s & tự động hóa
---

# 10. K3s và tự động hóa

## Giai đoạn 1: K3s trên laptop

K3s được cài đầu tiên trên **Dell 5559** (Ubuntu), laptop làm **master** duy nhất, dùng để học Kubernetes và chạy thử workload. Nhược điểm: master chạy trên Wi-Fi, phụ thuộc pin và chế độ sleep của laptop.

## Giai đoạn 2: master lên Proxmox, Dell làm worker

Cluster được dựng lại từ đầu: master chuyển sang VM trên ThinkCentre (cắm dây, Start at boot), Dell lùi về làm worker. Docker và Immich trên Dell **giữ nguyên**, không bị ảnh hưởng.

```mermaid
flowchart LR
  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    VM@{ device: "k3s:64", label: "<b>k3s server</b><br/>VM · 10.10.50.30" }
  end
  subgraph MAIN["WORK · 10.10.12.0/24"]
    D@{ device: "laptop", label: "<b>dell-worker</b><br/>k3s agent" }
  end
  PC@{ device: "laptop", label: "<b>PC cá nhân</b><br/>kubectl" }
  D e1@-->|6443| VM
  PC e2@-->|6443| VM
  e1@{ animate: true }
  e2@{ animate: true }
  class e1 eK8s
  class e2 eMain
  class LAB zLab
  class MAIN zMain
```

| Node | Vai trò | Máy | IP |
|---|---|---|---|
| VM K3s | server (master) | VM trên Proxmox | `10.10.50.30` |
| `dell-worker` | agent (worker) | Dell 5559 | TODO, xem cảnh báo bên dưới |

### Cài master trên VM

```bash
curl -sfL https://get.k3s.io | sh -s - server \
  --node-ip 10.10.50.30 \
  --tls-san 10.10.50.30 \
  --tls-san k3s.home.lab

sudo cat /var/lib/rancher/k3s/server/node-token   # token để worker join
```

`--tls-san` thêm IP và tên `k3s.home.lab` vào chứng chỉ của API server, để `kubectl` gọi bằng tên này không bị lỗi chứng chỉ.

:::warning `k3s.home.lab` không được trỏ về Caddy
Mọi `*.home.lab` đang trỏ về Caddy, nhưng Caddy chỉ proxy HTTP. API server `6443` cần một record riêng: `k3s.home.lab → 10.10.50.30` trên MikroTik.
:::

### Chuyển Dell thành worker

```bash
# Gỡ K3s master cũ (không đụng tới Docker, Immich)
/usr/local/bin/k3s-uninstall.sh

# Join vào master mới
curl -sfL https://get.k3s.io | \
  K3S_URL=https://10.10.50.30:6443 K3S_TOKEN=<K3S_TOKEN> \
  sh -s - agent --node-name dell-worker --node-ip <DELL_IP>
```

Kiểm tra từ master: `sudo k3s kubectl get nodes -o wide`, phải thấy cả hai node `Ready`.

### Lỗi đã gặp khi join

| Triệu chứng | Nguyên nhân | Cách sửa |
|---|---|---|
| Agent không lên | `--node-ip 10.10.12.50` không còn là IP của Dell (IP đã bị DHCP đổi) | Kiểm tra IP thật bằng `ip -4 a`, cài lại agent với IP đúng |
| Node vẫn mang tên `homelab-master` | K3s lấy hostname làm tên node | Cài lại agent với `--node-name dell-worker` |

:::caution TODO
Đặt **static lease** cho Dell trên MikroTik (IP > DHCP Server > Leases > Make Static) để IP không đổi nữa, rồi ghi IP đó vào [IP plan](../reference/ip-plan.md). Nếu IP đổi thì phải cài lại agent với `--node-ip` mới.
:::

### Dùng `kubectl` từ máy cá nhân

1. Lấy file `/etc/rancher/k3s/k3s.yaml` trên VM master.
2. Đổi dòng `server: https://127.0.0.1:6443` thành `https://10.10.50.30:6443` (hoặc `https://k3s.home.lab:6443`).
3. Lưu vào `%USERPROFILE%\.kube\config` trên Windows.

:::danger Không commit kubeconfig
File này có quyền admin toàn cluster. Không đưa vào repo, `.gitignore` đã chặn `kubeconfig*`.
:::

### Cổng cần mở khi bật firewall

Master ở HOMELAB, worker ở WORK. Hiện các mạng còn thông nhau nên chạy được. Khi bật [firewall tách mạng](../reference/firewall-policy.md), cần mở giữa `10.10.50.30` và Dell:

| Cổng | Dùng cho |
|---|---|
| `6443/tcp` | Worker và `kubectl` gọi API server |
| `8472/udp` | Flannel VXLAN, mạng giữa các Pod |
| `10250/tcp` | Kubelet (logs, exec, metrics) |

## Immich: tạm thời giữ trên Docker

Immich **không** chuyển vào K3s lúc này. Ảnh nằm trên ổ USB gắn vào Dell; đưa vào K3s thì Pod bị buộc chạy trên Dell và phụ thuộc ổ local, không được lợi gì từ cluster. Chỉ chuyển khi đã có **storage dùng chung** (NAS, NFS) để Pod chạy được trên node bất kỳ. Việc cần làm trước là backup, xem [chương 9](./backup-resilience.md).

## Bước tiếp theo trong cluster

Thứ tự đã thống nhất:

1. **Argo CD**: bootstrap bằng Helm 1 lần, sau đó Argo CD tự quản lý chính nó.
2. **MetalLB**: cấp VIP từ dải `10.10.50.200+`.
3. **Traefik + cert-manager**: cửa vào cho `*.apps.quocdinh.dev`.
4. **SOPS hoặc Sealed Secrets**: lưu secret trong Git an toàn.
5. **nginx-demo**: deploy thử trọn luồng Internet → Cloudflare → Caddy → VIP → Traefik → Pod.

### Bootstrap Argo CD

Values nằm ở `ops/kubernetes/bootstrap/argocd/values.yaml`. Chạy một lần từ máy có kubeconfig, đứng ở gốc repo:

```bash
helm repo add argo https://argoproj.github.io/argo-helm && helm repo update
helm upgrade --install argocd argo/argo-cd -n argocd --create-namespace \
  --version 10.0.1 -f ops/kubernetes/bootstrap/argocd/values.yaml
kubectl apply -f ops/kubernetes/projects/ -f ops/kubernetes/bootstrap/root-app.yaml
```

Root app sync thư mục `ops/kubernetes/applications/`, trong đó có Application `argocd` trỏ vào cùng chart và cùng file values. Từ đó, đổi cấu hình Argo CD chỉ cần sửa values rồi push. Chi tiết ở `ops/README.md`.

```mermaid
flowchart LR
  H@{ device: "ssh", label: "<b>helm install</b><br/>1 lần" }
  A@{ device: "argocd:64", label: "<b>Argo CD</b>" }
  R@{ device: "git", label: "<b>root-app</b><br/>ops/kubernetes/applications" }
  S@{ device: "argocd", label: "<b>App argocd</b><br/>tự quản lý" }
  N@{ device: "kubernetes", label: "<b>nginx-demo</b>" }
  H e1@--> A
  A e2@--> R
  R e3@--> S
  R e4@--> N
  S e5@-.->|cập nhật| A
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class e1,e2,e3,e4,e5 eK8s
```

:::caution TODO
Kiểm tra phiên bản chart mới nhất (`helm search repo argo/argo-cd`) trước khi cài, giữ `--version` và `targetRevision` giống nhau. Thêm credential nếu repo `homelab` để private.
:::

## Tự động hóa Proxmox bằng OpenTofu

Mục tiêu: không bấm tay trên giao diện Proxmox nữa. Mỗi VM, LXC được khai báo bằng code trong `ops/tofu/proxmox/`, Ansible lo phần cài đặt bên trong.

| Bước | Công cụ | Thư mục |
|---|---|---|
| Tạo VM, LXC (CPU, RAM, disk, IP, Start at boot) | OpenTofu, provider `bpg/proxmox` | `ops/tofu/proxmox/` |
| Cài phần mềm trong máy (K3s, Caddy, PostgreSQL...) | Ansible | `ops/ansible/` |

```mermaid
flowchart LR
  PR@{ device: "git", label: "<b>Pull request</b>" }
  PLAN@{ device: "opentofu", label: "<b>tofu plan</b><br/>comment vào PR" }
  MERGE@{ device: "git", label: "<b>Merge main</b>" }
  APPLY@{ device: "opentofu", label: "<b>tofu apply</b>" }
  subgraph LAB["HOMELAB"]
    RUN@{ device: "systemd", label: "<b>Self-hosted runner</b>" }
    PVE@{ device: "proxmox", label: "<b>Proxmox API</b><br/>10.10.50.10:8006" }
  end
  PR e1@--> PLAN
  PLAN e2@--> MERGE
  MERGE e3@--> APPLY
  APPLY e4@--> RUN
  RUN e5@--> PVE
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  class e1,e2,e3 eWan
  class e4,e5 eLab
  class LAB zLab
```

- **Pull request** chạy `tofu plan`, kết quả hiện ngay trong PR để xem trước sẽ tạo, sửa, xóa gì.
- **Merge vào `main`** mới chạy `tofu apply`.
- Runner của GitHub không vào được mạng nhà, nên cần một **self-hosted runner** chạy trong HOMELAB.
- Giai đoạn đầu chạy `tofu plan` và `tofu apply` **bằng tay** từ máy cá nhân. Khi code đã ổn mới chuyển sang GitHub Actions.

:::caution TODO
- Tạo API token riêng cho OpenTofu trên Proxmox, quyền tối thiểu. Lưu trong GitHub secrets hoặc SOPS, không commit.
- Chọn nơi lưu state (`*.tfstate` có secret, không commit).
- Import các VM, LXC đang có vào state thay vì tạo lại.
- Làm tương tự cho MikroTik (`ops/tofu/mikrotik/`) và Cloudflare (`ops/tofu/cloudflare/`).
:::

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
