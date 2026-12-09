---
sidebar_position: 13
title: 13. MetalLB & Traefik
---

# 13. MetalLB và Traefik: mở cửa cho ứng dụng trong K3s

Argo CD đã chạy, `nginx-demo` đã được deploy. Nhưng thử mở nó từ trình duyệt thì sao? Pod có IP, nhưng là IP **bên trong cluster** (dạng `10.42.x.x`), máy ngoài không gọi tới được. Lúc vào giao diện Argo CD, mình còn phải dùng `kubectl port-forward`. Chương này dựng con đường chính thức để đi từ mạng nhà vào ứng dụng trong K3s.

## Một request đi vào cluster bằng cách nào

Kubernetes có vài cách đưa một Service ra ngoài:

| Kiểu Service | Cách hoạt động | Nhược điểm |
|---|---|---|
| `ClusterIP` | Chỉ có IP nội bộ cluster | Bên ngoài không gọi được |
| `NodePort` | Mở một cổng cao (30000 đến 32767) trên **mọi** node | Phải nhớ IP node và số cổng, node đổi IP là hỏng |
| `LoadBalancer` | Xin một IP riêng, đẹp, cố định cho Service | Cần ai đó **cấp** IP đó |

Trên cloud, `LoadBalancer` tự có IP vì nhà cung cấp cloud cấp. Ở nhà không có ai làm việc đó, Service sẽ đứng mãi ở trạng thái `<pending>`. **MetalLB** sinh ra để lấp chỗ trống này.

Nhưng ta cũng không muốn mỗi ứng dụng một IP. Cách gọn hơn là chỉ **một** IP cho cả cluster, đặt **Traefik** ở đó, rồi Traefik nhìn vào tên miền trong request (`nginx-demo.apps.home.lab`, `argocd.home.lab`...) để chuyển tới đúng ứng dụng. Đó là vai trò của **Ingress**.

```mermaid
flowchart LR
  PC@{ device: "laptop", label: "<b>Trình duyệt</b><br/>nginx-demo.apps.home.lab" }
  CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>10.10.50.20" }
  subgraph K3S["K3s cluster"]
    VIP@{ device: "metallb", label: "<b>MetalLB VIP</b><br/>10.10.50.200" }
    TR@{ device: "traefik", label: "<b>Traefik</b><br/>Ingress" }
    APP1@{ device: "kubernetes", label: "<b>nginx-demo</b>" }
    APP2@{ device: "argocd", label: "<b>Argo CD</b>" }
  end
  PC e1@-->|HTTPS| CADDY
  CADDY e2@-->|HTTP| VIP
  VIP e3@--> TR
  TR e4@-->|theo hostname| APP1
  TR e5@-->|theo hostname| APP2
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  class e1 eMain
  class e2 eLab
  class e3,e4,e5 eK8s
  class K3S zK8s
```

Caddy vẫn là cửa vào chung của cả homelab. Nó không cần biết trong cluster có bao nhiêu ứng dụng, chỉ cần biết **một** địa chỉ: `10.10.50.200`.

## MetalLB "nhận" một IP như thế nào

Ở chế độ **Layer 2**, MetalLB chọn một node làm người phát ngôn. Khi máy khác trong mạng hỏi "ai đang giữ `10.10.50.200`?" (một gói **ARP**), node đó trả lời bằng địa chỉ MAC của chính nó. Từ đó mọi gói tin tới `10.10.50.200` đi vào node này, rồi kube-proxy chuyển tiếp tới Pod Traefik, dù Pod đang chạy trên node nào.

ARP chỉ có tác dụng **trong cùng một mạng**. `10.10.50.200` thuộc mạng HOMELAB, nên chỉ node nằm trong HOMELAB mới trả lời được. Master `k3s-master` ở `10.10.50.30` thì được. Dell ở mạng Work (`10.10.12.0/24`) thì không: nếu Dell được chọn làm người phát ngôn, câu trả lời của nó không bao giờ tới được ai trong HOMELAB. Vì vậy cấu hình MetalLB giới hạn việc quảng bá **chỉ trên `k3s-master`**.

:::tip Khi có thêm node trong HOMELAB
Thêm node vào `nodeSelectors` của L2Advertisement. Node phát ngôn chết thì MetalLB tự chuyển IP sang node còn lại, mất vài giây.
:::

## Vì sao tự cài Traefik thay vì dùng bản đi kèm K3s

K3s cài sẵn Traefik và một load balancer nhỏ tên **ServiceLB**. Rất tiện để bắt đầu, nhưng có hai vấn đề:

- **ServiceLB và MetalLB giành nhau** cùng một việc: cấp địa chỉ cho Service kiểu `LoadBalancer`. ServiceLB dùng luôn IP của các node, không có IP riêng. Phải tắt ServiceLB thì MetalLB mới làm chủ được.
- **Traefik đi kèm do K3s quản lý.** Phiên bản đổi theo mỗi lần nâng cấp K3s, cấu hình nằm trong một file trên máy master. Tự cài Traefik qua Argo CD thì phiên bản và cấu hình đều nằm trong Git, giống mọi thứ khác trong cluster.

## Các file trong repo

| File | Làm gì |
|---|---|
| `ops/kubernetes/applications/metallb.yaml` | Cài chart MetalLB vào namespace `metallb-system` |
| `ops/kubernetes/applications/metallb-config.yaml` | Áp dụng cấu hình trong `platform/metallb/` |
| `ops/kubernetes/platform/metallb/ip-pool.yaml` | Dải IP được cấp: `10.10.50.200` đến `10.10.50.220` |
| `ops/kubernetes/platform/metallb/l2-advertisement.yaml` | Quảng bá bằng ARP, chỉ trên `k3s-master` |
| `ops/kubernetes/applications/traefik.yaml` | Cài chart Traefik vào namespace `traefik` |
| `ops/kubernetes/platform/traefik/values.yaml` | Xin IP `10.10.50.200`, đặt Traefik làm IngressClass mặc định, tin header từ Caddy |

Có một chi tiết về **thứ tự**. `IPAddressPool` và `L2Advertisement` là loại tài nguyên do chính MetalLB định nghĩa (CRD). Áp dụng chúng trước khi MetalLB cài xong thì Kubernetes không hiểu đó là gì. Vì vậy:

- `metallb` có `sync-wave: "-2"`, `metallb-config` có `sync-wave: "-1"`: Argo CD làm theo thứ tự số tăng dần.
- `metallb-config` có thêm `SkipDryRunOnMissingResource` và `retry`: nếu CRD vẫn chưa sẵn sàng, Argo CD chờ rồi thử lại thay vì báo lỗi luôn.

Dải `.200` đến `.220` nằm ngoài DHCP pool của HOMELAB (`.100` đến `.199`), nên MikroTik không bao giờ cấp trùng.

## Bước 1: Tắt ServiceLB và Traefik đi kèm trên master

SSH vào `k3s-master`, tạo hoặc sửa file cấu hình của K3s:

```yaml title="/etc/rancher/k3s/config.yaml"
disable:
  - servicelb
  - traefik
```

```bash
sudo systemctl restart k3s
```

File `config.yaml` là cách khai báo tham số cho K3s mà không cần sửa lệnh cài: mỗi khóa trong file tương đương một tham số dòng lệnh. Sau khi khởi động lại, K3s tự gỡ Traefik và ServiceLB. Kiểm tra từ máy cá nhân, không còn Pod nào tên `traefik` hay `svclb` trong `kube-system`:

```bash
kubectl -n kube-system get pods
```

Từ lúc này tới khi xong bước 2, các Ingress tạm thời không có ai phục vụ. Đó là điều bình thường.

## Bước 2: Chọn phiên bản, push và để Argo CD làm việc

Kiểm tra bản chart mới nhất, sửa `targetRevision` trong `metallb.yaml` và `traefik.yaml` nếu cần:

```bash
helm repo add metallb https://metallb.github.io/metallb
helm repo add traefik https://traefik.github.io/charts
helm repo update
helm search repo metallb/metallb
helm search repo traefik/traefik
```

AppProject `homelab` cũng đã được thêm hai Helm repo này vào danh sách được phép. Vì AppProject được apply tay lúc bootstrap, apply lại một lần:

```bash
kubectl apply -f ops/kubernetes/projects/
```

Commit và push. `homelab-root` thấy ba file mới trong `applications/` và tạo ba Application. Theo dõi:

```bash
kubectl -n argocd get applications
kubectl -n metallb-system get pods
kubectl -n traefik get svc traefik
```

Khi xong, Service `traefik` phải có `EXTERNAL-IP` là `10.10.50.200`. Nếu cột này vẫn là `<pending>`, MetalLB chưa cấp được IP, xem `kubectl -n metallb-system get ipaddresspool,l2advertisement`.

## Bước 3: Thử gọi thẳng vào VIP

Từ máy cá nhân (trong mạng Work hoặc qua Tailscale):

```bash
curl -H "Host: nginx-demo.apps.home.lab" http://10.10.50.200
```

Phải thấy trang chào của nginx. Header `Host` chính là thứ Traefik dùng để quyết định gửi request tới ứng dụng nào. Bỏ header đó đi, Traefik trả về `404` vì không biết bạn muốn tới đâu.

Muốn thấy ARP hoạt động, xem bảng ARP trên MikroTik (**IP > ARP**): `10.10.50.200` sẽ mang **cùng MAC** với `10.10.50.30`. Đó là `k3s-master` đang "nhận" giùm VIP.

## Bước 4: Cho Caddy trỏ vào Traefik

Thêm vào Caddyfile trên LXC Caddy:

```text title="/etc/caddy/Caddyfile"
*.apps.home.lab, argocd.home.lab {
    tls internal
    reverse_proxy 10.10.50.200:80
}
```

```bash
sudo systemctl reload caddy
```

- `*.apps.home.lab` là **wildcard**: mọi ứng dụng sau này có tên dạng `<ten-app>.apps.home.lab` đều đi qua khối này. Thêm app mới không cần sửa Caddy nữa.
- Caddy giữ nguyên header `Host` khi chuyển tiếp, và tự thêm `X-Forwarded-Proto: https`. Traefik tin các header này vì `values.yaml` đã khai báo `trustedIPs: 10.10.50.20/32`.
- Argo CD có Ingress riêng với tên `argocd.home.lab` (bật trong `bootstrap/argocd/values.yaml`), nên được thêm vào cùng khối.

## Bước 5: DNS trên MikroTik

Tên phải trỏ về Caddy. Nếu MikroTik đang có một record regexp cho toàn bộ `*.home.lab`, không cần làm gì. Nếu đang dùng từng record riêng, thêm:

```bash
/ip dns static add regexp="^.*\\.apps\\.home\\.lab\$" address=10.10.50.20 comment="K3s apps qua Caddy"
/ip dns static add name=argocd.home.lab address=10.10.50.20
```

Kiểm tra trên Windows rồi mở trình duyệt:

```powershell
Resolve-DnsName nginx-demo.apps.home.lab   # 10.10.50.20
```

- `https://nginx-demo.apps.home.lab`
- `https://argocd.home.lab`, không cần port-forward nữa.

Nếu trình duyệt cảnh báo chứng chỉ, máy chưa tin CA nội bộ của Caddy, xem [chương 7](./caddy-reverse-proxy.md).

## Bước tiếp theo: ra Internet

Đường từ Internet sẽ là Cloudflare → tunnel → Caddy → `10.10.50.200`, với một khối Caddy tương tự:

```text
http://*.apps.quocdinh.dev {
    reverse_proxy 10.10.50.200:80
}
```

:::warning Chứng chỉ cho tên miền hai cấp
Chứng chỉ miễn phí của Cloudflare (Universal SSL) chỉ bao `quocdinh.dev` và `*.quocdinh.dev`, **không** bao `*.apps.quocdinh.dev`. Có hai hướng: mua Advanced Certificate Manager của Cloudflare, hoặc đặt tên public một cấp (ví dụ `nginx-demo.quocdinh.dev`) và trỏ từng tên trong tunnel. Cần chọn trước khi public ứng dụng đầu tiên.
:::

:::caution TODO
- Chọn cách đặt tên public, cấu hình tunnel và Cloudflare Access cho app cần bảo vệ.
- cert-manager khi cần HTTPS ngay trong cluster.
- Thử Gateway API của Traefik thay cho Ingress.
:::
