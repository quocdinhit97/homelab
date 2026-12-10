---
sidebar_position: 10
title: 10. K3s & Argo CD
---

# 10. K3s: dựng một cluster Kubernetes thật và để Git điều khiển nó

Đến đây homelab đã có Proxmox, Caddy, Cloudflare Tunnel, PostgreSQL. Mỗi service chạy trong một LXC riêng, cài và cập nhật bằng tay. Cách này ổn khi có năm, sáu service. Nhưng khi muốn deploy nhiều ứng dụng nhỏ, cập nhật thường xuyên, tự khởi động lại khi lỗi, thì mình cần một thứ lo phần "vận hành" thay mình. Đó là Kubernetes.

## Kubernetes làm gì, và vì sao chọn K3s

Kubernetes nhận vào một **trạng thái mong muốn** ("tôi muốn 2 bản nginx, mở cổng 80") rồi liên tục so với **trạng thái thực tế** và sửa cho khớp. Pod chết thì tạo lại, node hỏng thì dời Pod sang node khác.

Một cluster có hai vai trò:

| Vai trò | Trong K3s gọi là | Làm gì |
|---|---|---|
| **Control plane** (master) | `k3s server` | Giữ trạng thái cluster, nhận lệnh `kubectl` qua API server cổng `6443`, quyết định Pod chạy ở đâu |
| **Worker** | `k3s agent` | Thực sự chạy container, báo cáo tình trạng về master |

Kubernetes bản đầy đủ nặng và nhiều thành phần. **K3s** đóng gói tất cả vào một file chạy duy nhất, ăn ít RAM, cài bằng một lệnh, và đi kèm sẵn những thứ cần cho homelab: Traefik làm ingress, Flannel làm mạng giữa các Pod, một load balancer đơn giản. Rất hợp để học và chạy trên máy nhỏ.

## Master nên đặt ở đâu

Lần đầu thử K3s, cách nhanh nhất là cài lên chiếc Dell 5559, một node vừa làm master vừa làm worker. Học được, nhưng có một vấn đề: **master là bộ não của cluster**. Laptop chạy Wi-Fi, có pin, có thể sleep. Master mà rớt mạng thì cả cluster đứng.

Cách tốt hơn là tách hai vai trò:

- **Master** chạy trong một VM trên ThinkCentre: cắm dây, bật **Start at boot**, có thể snapshot và backup bằng Proxmox.
- **Dell** lùi về làm **worker**: góp CPU, RAM để chạy workload. Worker có rớt một lúc thì master chỉ đơn giản dời Pod đi chỗ khác.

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

:::tip Sau này muốn chịu lỗi tốt hơn
Một master vẫn là một điểm chết duy nhất. K3s hỗ trợ 3 master chạy chung (embedded etcd). Khi có thêm máy, đó là bước tiếp theo tự nhiên.
:::

## Bước 1: Cài master trong VM

VM `10.10.50.30` trên Proxmox, Ubuntu Server. Cài K3s ở chế độ server:

```bash
curl -sfL https://get.k3s.io | sh -s - server \
  --node-ip 10.10.50.30 \
  --tls-san 10.10.50.30 \
  --tls-san k3s.home.lab
```

| Tham số | Ý nghĩa |
|---|---|
| `server` | Chạy vai trò control plane |
| `--node-ip` | IP mà node dùng để nói chuyện với các node khác. Ghi rõ để K3s không tự chọn nhầm card mạng |
| `--tls-san` | Thêm IP và tên vào chứng chỉ của API server. Nhờ vậy `kubectl` gọi `https://k3s.home.lab:6443` không bị báo lỗi chứng chỉ |

Lấy **token**, thứ mà worker dùng để chứng minh nó được phép tham gia cluster:

```bash
sudo cat /var/lib/rancher/k3s/server/node-token
```

:::danger Token là secret
Ai có token đều join được máy vào cluster của bạn. Không dán vào tài liệu hay commit vào repo. Trong tài liệu dùng `<K3S_TOKEN>`.
:::

## Bước 2: Đặt tên cho API server

Mọi `*.home.lab` đang trỏ về Caddy. Nhưng Caddy chỉ hiểu HTTP, còn API server `6443` là một kết nối TLS đi thẳng. Vì vậy `k3s.home.lab` cần một **record riêng** trên MikroTik, record cụ thể luôn được ưu tiên hơn record chung:

```bash
/ip dns static add name=k3s.home.lab address=10.10.50.30
```

## Bước 3: Biến Dell thành worker

Nếu trước đó Dell đã chạy K3s, gỡ bản cũ đi trước. Script gỡ của K3s chỉ xóa K3s, Docker và Immich vẫn chạy bình thường:

```bash
/usr/local/bin/k3s-uninstall.sh
```

Rồi cài lại ở chế độ agent:

```bash
curl -sfL https://get.k3s.io | \
  K3S_URL=https://10.10.50.30:6443 K3S_TOKEN=<K3S_TOKEN> \
  sh -s - agent --node-name dell-worker --node-ip <DELL_IP>
```

| Tham số | Ý nghĩa |
|---|---|
| `K3S_URL` | Địa chỉ API server của master. Có biến này, script tự hiểu máy này là agent |
| `K3S_TOKEN` | Token lấy ở bước 1 |
| `--node-name` | Tên node trong cluster. Mặc định K3s lấy hostname, đặt rõ để dễ nhận biết |
| `--node-ip` | IP **thật** của Dell lúc này. Xem bằng `ip -4 a` |

Kiểm tra trên master, cả hai node phải `Ready`:

```bash
sudo k3s kubectl get nodes -o wide
```

### Khi agent không chịu join

Hai lỗi rất dễ gặp ở bước này:

| Triệu chứng | Nguyên nhân | Cách sửa |
|---|---|---|
| `k3s-agent` khởi động rồi chết liên tục | `--node-ip` là một IP không còn nằm trên máy, thường do DHCP đã cấp IP khác | Xem IP thật bằng `ip -4 a`, cài lại agent với IP đúng |
| Node hiện tên cũ (ví dụ `homelab-master`) | K3s lấy hostname làm tên node | Cài lại agent với `--node-name dell-worker` |

Bài học từ lỗi đầu tiên: **máy trong cluster cần IP cố định**. Vào MikroTik, **IP > DHCP Server > Leases**, chọn Dell, bấm **Make Static**. Từ đó IP không bao giờ đổi, và `--node-ip` luôn đúng.

:::caution TODO
Đặt static lease cho Dell và ghi IP vào [IP plan](../reference/ip-plan.md).
:::

## Bước 4: Điều khiển cluster từ máy cá nhân

`kubectl` cần một file **kubeconfig**: địa chỉ API server và chứng chỉ để đăng nhập.

1. Trên master, mở `/etc/rancher/k3s/k3s.yaml`.
2. Đổi `server: https://127.0.0.1:6443` thành `https://k3s.home.lab:6443` (hoặc `https://10.10.50.30:6443`).
3. Lưu vào `%USERPROFILE%\.kube\config` trên Windows, rồi chạy `kubectl get nodes`.

Ở ngoài nhà vẫn dùng được, vì Tailscale đã đưa mạng HOMELAB và tên `home.lab` tới máy cá nhân ([chương 11](./tailscale.md)).

:::danger Không commit kubeconfig
File này có quyền admin toàn cluster. `.gitignore` của repo đã chặn `kubeconfig*`.
:::

## Các node nói chuyện với nhau qua cổng nào

Master ở HOMELAB, worker ở WORK. Khi bật [firewall tách mạng](../reference/firewall-policy.md), phải mở đủ các luồng sau, nếu không cluster sẽ "nửa sống nửa chết": node vẫn `Ready` nhưng Pod trên hai máy không gọi được nhau.

| Cổng | Dùng cho |
|---|---|
| `6443/tcp` | Worker và `kubectl` gọi API server |
| `8472/udp` | Flannel VXLAN: mạng ảo nối Pod giữa các node |
| `10250/tcp` | Kubelet: `kubectl logs`, `kubectl exec`, metrics |

## Có nên đưa Immich vào K3s?

Nghe thì hấp dẫn: cluster đã có, sao không chuyển hết vào? Nhưng hãy nhìn vào thứ quan trọng nhất của Immich: **dữ liệu**. Ảnh nằm trên ổ SSD cắm USB vào Dell, database nằm trên ổ trong máy.

Kubernetes mạnh nhất khi Pod **chạy được ở bất kỳ node nào**. Với dữ liệu nằm trên ổ của riêng Dell, Pod Immich buộc phải dính vào Dell. Mình phải viết thêm cấu hình (PersistentVolume, node affinity) mà không được lợi gì: Dell tắt thì Immich vẫn tắt, y như chạy Docker.

Vì vậy Immich cứ chạy trên Docker. Việc đáng làm trước là **backup** ([chương 9](./backup-resilience.md)). Khi có **storage dùng chung** (NAS chia sẻ qua NFS, hoặc storage phân tán như Longhorn), Pod có thể chạy ở node nào cũng thấy cùng dữ liệu. Lúc đó chuyển Immich vào K3s mới thực sự có ý nghĩa.

## GitOps: để Git điều khiển cluster

Có cluster rồi, deploy thế nào? Cách đơn giản nhất là `kubectl apply -f` từ máy mình. Nhưng sau vài tuần sẽ không ai nhớ trong cluster đang chạy gì, bản nào, ai sửa lúc nào.

**GitOps** đảo ngược lại: Git là nguồn sự thật duy nhất. Một công cụ chạy trong cluster liên tục đọc Git và kéo cluster về đúng như trong Git. Muốn thay đổi gì, sửa file, commit, push. Muốn quay lại bản trước, `git revert`.

**Argo CD** là công cụ làm việc đó, kèm giao diện web cho thấy từng ứng dụng đang khớp hay lệch so với Git.

### App of apps

Thay vì khai báo từng ứng dụng bằng tay trong Argo CD, mình tạo **một** Application gốc (`root-app`) trỏ vào thư mục `ops/kubernetes/applications/`. Mỗi file trong thư mục đó lại là một Application. Thêm ứng dụng mới chỉ cần thêm một file vào thư mục và push.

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

### Argo CD quản lý chính nó

Có một câu hỏi "con gà quả trứng": Argo CD deploy mọi thứ từ Git, vậy ai deploy Argo CD? Cách gọn nhất:

1. Cài Argo CD **một lần** bằng Helm, từ máy mình.
2. Trong Git có một Application tên `argocd` trỏ vào đúng chart và đúng file values đã dùng ở bước 1.
3. Từ đó Argo CD tự nâng cấp, tự sửa cấu hình của chính nó theo Git. Lệnh `helm` không cần chạy lại nữa.

Các file liên quan trong repo:

| File | Vai trò |
|---|---|
| `ops/kubernetes/bootstrap/argocd/values.yaml` | Cấu hình Argo CD, dùng cho cả lần cài tay lẫn Application `argocd` |
| `ops/kubernetes/projects/homelab.yaml` | AppProject `homelab`: giới hạn app được lấy code từ đâu |
| `ops/kubernetes/bootstrap/root-app.yaml` | Application gốc, sync thư mục `applications/` |
| `ops/kubernetes/applications/argocd.yaml` | Application để Argo CD tự quản lý chính nó |
| `ops/kubernetes/applications/nginx-demo.yaml` | Ứng dụng thử nghiệm đầu tiên |

## Cài Argo CD từng bước

### Chuẩn bị

- **`kubectl` đã gọi được cluster** từ máy cá nhân (bước 4 ở trên). Thử `kubectl get nodes`.
- **Cài Helm**, trình quản lý gói của Kubernetes. Trên Windows: `winget install Helm.Helm`, mở lại terminal rồi `helm version`.
- **Repo đã push lên GitHub.** Argo CD đọc từ GitHub, không đọc thư mục trên máy bạn. Mọi thứ trong `ops/kubernetes/` phải có trên nhánh `main` của `github.com/quocdinhit97/homelab`.
- **Repo public hay private?** Public thì Argo CD đọc được ngay. Private thì cần thêm bước 7 bên dưới.

Mọi lệnh bên dưới chạy ở **thư mục gốc của repo**, vì đường dẫn file values là đường dẫn tương đối.

### Bước 1: Thêm Helm repo và chọn phiên bản

```bash
helm repo add argo https://argoproj.github.io/argo-helm
helm repo update
helm search repo argo/argo-cd --versions | head -5
```

Cột `CHART VERSION` là phiên bản của chart, `APP VERSION` là phiên bản Argo CD bên trong. Chọn bản chart mới nhất, rồi ghi **cùng một số** vào hai chỗ:

- tham số `--version` ở bước 2,
- `targetRevision` trong `ops/kubernetes/applications/argocd.yaml` (đang là `10.0.1`).

Hai số này phải giống nhau. Nếu lệch, ngay khi Argo CD bắt đầu tự quản lý, nó sẽ nâng hoặc hạ chính nó sang bản trong Git. Sửa xong `argocd.yaml` thì commit và push.

### Bước 2: Cài bằng Helm

```bash
helm upgrade --install argocd argo/argo-cd \
  --namespace argocd --create-namespace \
  --version 10.0.1 \
  -f ops/kubernetes/bootstrap/argocd/values.yaml
```

| Tham số | Ý nghĩa |
|---|---|
| `upgrade --install` | Chưa có thì cài, có rồi thì nâng cấp. Chạy lại nhiều lần vẫn an toàn |
| `argocd` | Tên release. Phải trùng `releaseName` trong `argocd.yaml`, để Argo CD nhận ra đây là chính nó |
| `--namespace argocd` | Mọi thành phần của Argo CD nằm riêng trong namespace `argocd` |
| `-f values.yaml` | Cấu hình của mình |

Trong `values.yaml` có ba thứ đáng chú ý:

- `server.insecure: true`: Argo CD server chạy HTTP. TLS sẽ do Caddy hoặc Traefik đảm nhận phía trước, giống mọi service khác trong homelab.
- `dex.enabled: false`: tắt Dex (bộ SSO đi kèm). Sau này nối thẳng Keycloak bằng OIDC.
- `global.domain: argocd.home.lab`: tên miền sẽ dùng khi đưa giao diện ra qua Caddy.

### Bước 3: Chờ các Pod chạy

```bash
kubectl -n argocd get pods -w
```

Chờ tới khi tất cả là `Running` và `1/1` (nhấn `Ctrl+C` để thoát). Mỗi Pod là một phần của Argo CD:

| Pod | Làm gì |
|---|---|
| `argocd-server` | Giao diện web và API |
| `argocd-repo-server` | Clone repo Git, render Helm chart ra manifest |
| `argocd-application-controller` | Trái tim của Argo CD: liên tục so manifest với cluster và sync |
| `argocd-redis` | Cache cho các thành phần trên |
| `argocd-applicationset-controller` | Sinh Application hàng loạt theo mẫu (chưa dùng tới) |
| `argocd-notifications-controller` | Gửi thông báo khi app sync, lỗi (chưa dùng tới) |

### Bước 4: Lấy mật khẩu admin

Lần đầu cài, Argo CD tạo sẵn tài khoản `admin` với mật khẩu ngẫu nhiên, cất trong một Secret. Giá trị trong Secret được mã hóa base64 nên cần giải mã.

PowerShell (Windows):

```powershell
$p = kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath="{.data.password}"
[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p))
```

Bash (Linux, macOS, hoặc trên VM master):

```bash
kubectl -n argocd get secret argocd-initial-admin-secret \
  -o jsonpath="{.data.password}" | base64 -d; echo
```

### Bước 5: Mở giao diện web

Lúc này Argo CD chưa được đưa ra ngoài qua Caddy hay Traefik. Cách nhanh nhất để vào là **port-forward**: `kubectl` mở một đường hầm từ máy mình tới Service bên trong cluster.

```bash
kubectl -n argocd port-forward svc/argocd-server 8080:80
```

Giữ terminal đó mở, rồi vào `http://localhost:8080`, đăng nhập `admin` với mật khẩu ở bước 4. Đóng terminal là đường hầm mất.

:::tip Sau này
Khi đã có MetalLB và Traefik, giao diện sẽ có địa chỉ cố định `argocd.home.lab` qua Caddy, không cần port-forward nữa.
:::

### Bước 6: Đổi mật khẩu

Trong giao diện, vào **User Info > Update Password**. Đổi xong thì xóa Secret chứa mật khẩu ban đầu, vì nó không còn dùng tới và không nên để mật khẩu nằm sẵn trong cluster:

```bash
kubectl -n argocd delete secret argocd-initial-admin-secret
```

### Bước 7: Cho Argo CD đọc repo private (bỏ qua nếu repo public)

Argo CD cần một token để clone repo:

1. Trên GitHub: **Settings > Developer settings > Fine-grained tokens > Generate new token**. Chỉ chọn repo `homelab`, quyền **Contents: Read-only**. Đặt hạn dùng.
2. Trong giao diện Argo CD: **Settings > Repositories > Connect Repo**, chọn **HTTPS**, URL `https://github.com/quocdinhit97/homelab.git`, username là tên GitHub, password là token. Bấm **Connect**, trạng thái phải là `Successful`.

:::danger Không commit token
Token chỉ nhập trên giao diện, hoặc sau này mã hóa bằng SOPS/Sealed Secrets. Không ghi vào file YAML trong repo.
:::

### Bước 8: Giao quyền cho Git

Đây là bước biến cluster thành GitOps:

```bash
kubectl apply -f ops/kubernetes/projects/
kubectl apply -f ops/kubernetes/bootstrap/root-app.yaml
```

- Lệnh đầu tạo AppProject `homelab`. Các app (`argocd`, `nginx-demo`) thuộc project này, nên project phải có trước.
- Lệnh sau tạo `homelab-root`. Đây là lần cuối mình `kubectl apply` tay. Từ giờ mọi thứ khác đi qua Git.

### Bước 9: Xem các app sync

```bash
kubectl -n argocd get applications
```

Sau một lúc sẽ thấy:

| App | Từ đâu ra | Kỳ vọng |
|---|---|---|
| `homelab-root` | Bước 8 | `Synced`, `Healthy` |
| `argocd` | `homelab-root` tạo ra từ `applications/argocd.yaml` | `Synced`, `Healthy` |
| `nginx-demo` | `homelab-root` tạo ra từ `applications/nginx-demo.yaml` | `Synced`, `Healthy` |

Hai cột trạng thái nghĩa là:

- **Sync**: `Synced` là cluster đã khớp với Git, `OutOfSync` là còn khác.
- **Health**: `Healthy` là các thành phần đang chạy tốt, `Progressing` là đang khởi động, `Degraded` là có lỗi.

Trong giao diện web, bấm vào từng app để xem cây tài nguyên: Deployment sinh ra ReplicaSet, ReplicaSet sinh ra Pod. Đây là cách nhanh nhất để hiểu một chart Helm thực sự tạo ra những gì.

### Bước 10: Kiểm tra Argo CD đã tự quản lý chính nó

App `argocd` `Synced` và `Healthy` nghĩa là Argo CD đã "nhận" toàn bộ những gì Helm cài ở bước 2. Thử một thay đổi nhỏ để chắc chắn:

1. Thêm vào `ops/kubernetes/bootstrap/argocd/values.yaml`:
   ```yaml
   configs:
     cm:
       timeout.reconciliation: 120s   # Argo CD kiểm tra Git mỗi 2 phút
   ```
   (gộp vào khóa `configs` đang có, không tạo khóa `configs` thứ hai).
2. Commit và push.
3. Trong giao diện, app `argocd` chuyển `OutOfSync` rồi tự sync về `Synced`. Kiểm tra: `kubectl -n argocd get cm argocd-cm -o yaml` phải thấy dòng mới.

Từ giờ, **không chạy `helm upgrade` cho Argo CD nữa**. Muốn nâng cấp thì đổi `targetRevision` trong `argocd.yaml` rồi push.

### Khi có lỗi

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| `authentication required` hoặc `repository not found` | Repo private chưa có credential, hoặc URL sai | Làm bước 7, kiểm tra URL có đuôi `.git` |
| `app path does not exist` | Chưa push, hoặc push lên nhánh khác `main` | `git push`, kiểm tra trên GitHub có `ops/kubernetes/applications/` |
| App bị từ chối vì project | Repo không nằm trong `sourceRepos` của AppProject | Thêm repo vào `ops/kubernetes/projects/homelab.yaml`, apply lại |
| App `argocd` lỗi khi sync CRD, báo quá lớn | CRD của Argo CD vượt giới hạn của client-side apply | Giữ `ServerSideApply=true` trong `argocd.yaml` |
| Sau khi sync, phiên bản Argo CD tự đổi | `--version` và `targetRevision` khác nhau | Sửa cho giống nhau, push |
| `port-forward` báo `connection refused` | Pod `argocd-server` chưa sẵn sàng | Chờ bước 3 xong rồi thử lại |
| `nginx-demo` đứng ở `Progressing` | Ingress chưa có địa chỉ, hoặc Pod chưa kéo xong image | `kubectl get ingress,pods -n nginx-demo`, xem cột ADDRESS và trạng thái Pod |

## Những gì sẽ học tiếp trong cluster

Mỗi bước dưới đây mở khóa cho bước sau, nên đi đúng thứ tự:

1. **MetalLB.** Trên cloud, Service kiểu `LoadBalancer` tự có IP public. Ở nhà không có ai cấp IP đó. MetalLB làm việc này: lấy IP từ dải `10.10.50.200+` và "nhận" IP đó trong mạng LAN. Đây là cái **VIP** mà Caddy sẽ trỏ vào.
2. **Traefik + cert-manager.** Traefik nhận request ở VIP và chia theo hostname tới từng ứng dụng. cert-manager tự xin và gia hạn chứng chỉ cho `*.apps.quocdinh.dev`.
3. **Secret trong Git.** GitOps nghĩa là mọi thứ nằm trong Git, nhưng mật khẩu thì không được nằm trong Git dạng chữ thường. SOPS hoặc Sealed Secrets mã hóa secret trước khi commit, chỉ cluster mới giải mã được.
4. **nginx-demo chạy trọn đường.** Một ứng dụng nhỏ để kiểm tra toàn bộ luồng: Internet → Cloudflare → Caddy → VIP → Traefik → Pod.

Phần hạ tầng bên dưới (tạo VM, LXC) cũng sẽ chuyển sang code, xem [chương 12](./infrastructure-as-code.md).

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
