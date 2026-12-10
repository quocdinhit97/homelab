---
sidebar_position: 15
title: 15. Public app bằng một commit
---

# 15. Public app bằng một commit: external-dns và tunnel riêng cho K3s

App trong K3s giờ đã có địa chỉ nội bộ đẹp: `nginx-demo.apps.home.lab`, đi qua Caddy rồi vào Traefik. Bước tiếp theo là cho bạn bè ngoài Internet mở được app, ví dụ `nginx-demo.quocdinh.dev` hay `nhatky.vivu.dev`.

Cách quen thuộc từ [chương 4](./cloudflare-tunnel.md) là vào dashboard Cloudflare, thêm một public hostname cho tunnel, rồi thêm site block trong Caddy. Làm vài lần thì ổn, nhưng mỗi app lại là hai chỗ sửa tay, và không ai nhớ hostname nào còn dùng, hostname nào bị bỏ quên. Chương này đặt một mục tiêu rõ ràng hơn: **muốn public app, chỉ cần thêm một dòng host vào Ingress và push**. Gỡ dòng đó ra thì app biến mất khỏi Internet.

## Ba mảnh ghép

Để một request từ Internet tới được Pod, cần đủ ba thứ:

1. **Tên miền**: `nginx-demo.quocdinh.dev` phải có record DNS trên Cloudflare.
2. **Đường vào**: Cloudflare phải biết chuyển request đó vào nhà mình, tới đúng Traefik.
3. **Chìa khóa**: để tự tạo DNS cần API token, để mở tunnel cần credentials. Hai thứ này là secret, phải nằm trong Git mà vẫn an toàn.

Mỗi mảnh có một công cụ lo:

| Mảnh | Công cụ | Làm gì |
|---|---|---|
| Tên miền | **external-dns** | Đọc Ingress trong cluster, tạo CNAME trên Cloudflare cho từng host |
| Đường vào | **cloudflared** trong K3s | Giữ tunnel mở ra Cloudflare, chuyển mọi request vào Traefik |
| Chìa khóa | **SOPS + age + KSOPS** | Mã hóa secret trong Git, Argo CD giải mã khi deploy |

```mermaid
flowchart LR
  GIT@{ device: "git", label: "<b>Git</b><br/>Ingress host:<br/>nginx-demo.quocdinh.dev" }
  USER@{ device: "user", label: "<b>Người dùng</b>" }
  CF@{ device: "cloudflare:64", label: "<b>Cloudflare</b><br/>DNS · TLS" }
  subgraph K3S["K3s"]
    ARGO@{ device: "argocd", label: "<b>Argo CD</b>" }
    EDNS@{ device: "kubernetes", label: "<b>external-dns</b>" }
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b><br/>2 Pod" }
    TRF@{ device: "traefik", label: "<b>Traefik</b>" }
    APP@{ device: "kubernetes", label: "<b>nginx-demo</b>" }
  end
  GIT e1@--> ARGO
  ARGO e2@--> APP
  EDNS e3@-->|API: tạo CNAME| CF
  USER e4@-->|HTTPS| CF
  CF e5@-->|tunnel| CFD
  CFD e6@-->|HTTP + Host| TRF
  TRF e7@--> APP
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  e6@{ animate: true }
  e7@{ animate: true }
  class e4,e5 ePublic
  class e6,e7 eLab
  class K3S zLab
```

## Vài lựa chọn trước khi bắt tay

### Tên app nên là `a.quocdinh.dev` hay `a.apps.quocdinh.dev`?

Bản nội bộ dùng `*.apps.home.lab` vì Caddy tự cấp chứng chỉ cho mọi tên. Với Cloudflare thì khác: chứng chỉ miễn phí (Universal SSL) chỉ phủ `quocdinh.dev` và `*.quocdinh.dev`, tức **một cấp** subdomain. Tên `a.apps.quocdinh.dev` là hai cấp, trình duyệt sẽ báo lỗi chứng chỉ trừ khi trả tiền cho Advanced Certificate. Vì vậy public dùng thẳng `a.quocdinh.dev`, `a.vivu.dev`.

### Vì sao một tunnel mới, không dùng lại tunnel cũ?

Tunnel ở chương 4 được quản lý trên dashboard (remote-managed): mỗi hostname là một dòng cấu hình trên web, trỏ về Caddy. Muốn GitOps thì cấu hình tunnel phải nằm trong Git. Có thể sửa tunnel cũ qua API, nhưng nó đang phục vụ Proxmox, Keycloak, Immich, những thứ không nằm trong K3s. Tách riêng gọn hơn:

| Tunnel | Connector | Đi tới | Dùng cho |
|---|---|---|---|
| Tunnel cũ | LXC `10.10.50.111`, Dell | Caddy `10.10.50.20` | `pve`, `auth`, Immich |
| `homelab-k3s` | 2 Pod trong K3s | Traefik trong cluster | Mọi app trong K3s |

Tunnel mới là **locally-managed**: file cấu hình nằm trong repo, cloudflared đọc từ ConfigMap. Một tunnel phục vụ được mọi domain trong cùng tài khoản Cloudflare, nên 2 hay 4 domain đều dùng chung.

### Vì sao không đi qua Caddy nữa?

Caddy hữu ích cho đường nội bộ vì nó cấp HTTPS bằng CA riêng. Với đường public, Cloudflare đã lo HTTPS ở edge, cloudflared nói chuyện với Traefik bằng HTTP ngay trong cluster. Đi thẳng thì bớt một chặng, và quan trọng hơn là thêm app không phải sửa Caddyfile.

### Có những cách nào để tự tạo DNS?

| Cách | Cách làm | Hợp với |
|---|---|---|
| **external-dns** | Đọc host trong Ingress, tự tạo/xóa record | App trong K3s: tên miền nằm cùng chỗ với app |
| OpenTofu `cloudflare` provider | Khai báo record trong `ops/tofu/cloudflare`, plan khi mở PR, apply khi merge | Thứ nằm ngoài K3s: tunnel cũ, record của Proxmox, Keycloak |
| Operator riêng cho tunnel (vd. cloudflare-operator) | Một CRD tạo cả DNS lẫn cấu hình tunnel | Muốn gom hết vào một chỗ, chấp nhận phụ thuộc dự án nhỏ hơn |

external-dns là dự án của Kubernetes SIG, hỗ trợ rất nhiều nhà cung cấp DNS. Điểm hay nhất: tên miền là một phần của app. Xóa app, record tự đi theo. OpenTofu không thua kém, chỉ là hợp với lớp hạ tầng hơn, và sẽ quay lại ở chương OpenTofu cho Cloudflare.

## Bước 1: SOPS và age, chìa khóa cho cả repo

### Hoạt động thế nào

**age** là công cụ mã hóa đơn giản: một cặp key, public key để khóa, private key để mở. **SOPS** dùng age để mã hóa *giá trị* trong file YAML nhưng giữ nguyên *khóa*, nên file trong Git vẫn đọc được cấu trúc:

```yaml
stringData:
  api-token: ENC[AES256_GCM,data:7xQ...,type:str]
```

**KSOPS** là plugin của kustomize. Khi Argo CD render manifest, KSOPS dùng private key để giải mã, Secret thật chỉ xuất hiện trong cluster.

So với Sealed Secrets (mã hóa bằng key của controller trong cluster), SOPS có lợi thế: cluster cháy thì vẫn giải mã được bằng private key cất riêng, và cùng một key dùng được cho Ansible, OpenTofu sau này.

### Làm

Trên PC Windows:

```powershell
winget install FiloSottile.age
winget install --id SecretsOPerationS.SOPS --exact
```

Tạo key, cất ở chỗ SOPS tự tìm trên Windows:

```powershell
mkdir $env:APPDATA\sops\age
age-keygen -o $env:APPDATA\sops\age\keys.txt
```

Lệnh in ra `Public key: age1...`, khoảng 60 ký tự. Đừng dùng cờ `-pq` (key chống lượng tử, dài hàng nghìn ký tự): KSOPS trong Argo CD chưa đọc được loại key này. Dán public key đó vào `.sops.yaml` ở gốc repo, thay cho `<AGE_PUBLIC_KEY>`:

```yaml
creation_rules:
  - path_regex: ops[\\/]kubernetes[\\/].*\.sops\.yaml$
    encrypted_regex: ^(data|stringData)$
    age: age1...
```

- `path_regex`: chỉ áp dụng cho file kết thúc bằng `.sops.yaml` trong `ops/kubernetes/`. `[\\/]` khớp cả dấu `/` lẫn `\`: trên Windows SOPS so regex với đường dẫn kiểu `ops\kubernetes\...`, ghi `ops/kubernetes/` sẽ báo `no matching creation rules found`.
- `encrypted_regex`: chỉ mã hóa phần `data`/`stringData`, để `kind`, `metadata` vẫn đọc được khi review.

:::danger Private key
`keys.txt` là chìa khóa mở mọi secret trong repo. Không commit, và cất thêm một bản ngoài máy (trình quản lý mật khẩu). Mất nó thì không giải mã lại được.
:::

Đưa private key vào cluster cho Argo CD, **trước** khi push cấu hình KSOPS (repo-server cần Secret này để khởi động):

```powershell
kubectl -n argocd create secret generic sops-age --from-file=keys.txt=$env:APPDATA\sops\age\keys.txt
```

Secret này là thứ duy nhất tạo tay, giống như bootstrap Argo CD. Mọi secret khác từ giờ đi qua Git.

Phía Argo CD, `ops/kubernetes/bootstrap/argocd/values.yaml` có thêm hai phần:

- `configs.cm.kustomize.buildOptions: --enable-alpha-plugins --enable-exec`: cho kustomize chạy plugin như KSOPS.
- `repoServer`: một initContainer chép `ksops` và bản `kustomize` đi kèm vào repo-server, mount Secret `sops-age` và chỉ đường cho SOPS bằng `SOPS_AGE_KEY_FILE`.

Push xong, Application `argocd` tự cập nhật chính nó, repo-server khởi động lại với KSOPS.

## Bước 2: tạo tunnel `homelab-k3s`

```powershell
cloudflared tunnel login
cloudflared tunnel create homelab-k3s
```

- `login`: mở trình duyệt để chọn tài khoản, lưu `cert.pem` vào `~/.cloudflared/`. File này cho phép tạo tunnel, chỉ cần ở máy quản trị.
- `create`: tạo tunnel, in ra **Tunnel ID** và ghi `~/.cloudflared/<TUNNEL_ID>.json`. File JSON này là credentials, Pod cloudflared cần nó để kết nối.

Thay `<TUNNEL_ID>` trong hai chỗ: `ops/kubernetes/platform/cloudflared/config.yaml` và `--default-targets` trong `ops/kubernetes/platform/external-dns/values.yaml`. Tunnel ID không phải secret, nó công khai trong mọi CNAME.

Mã hóa credentials:

```powershell
cd ops/kubernetes/platform/cloudflared
copy credentials.example.yaml credentials.sops.yaml
# dán nội dung file <TUNNEL_ID>.json vào credentials.json trong credentials.sops.yaml
sops -e -i credentials.sops.yaml
```

Mở lại file, thấy `ENC[...]` là đã an toàn để commit.

### cloudflared trong cluster đọc gì

```yaml
tunnel: <TUNNEL_ID>
credentials-file: /etc/cloudflared/creds/credentials.json
metrics: 0.0.0.0:2000
no-autoupdate: true
ingress:
- service: http://traefik.traefik.svc.cluster.local:80
```

- `ingress` chỉ có một luật, không ghi hostname: mọi request vào tunnel đều chuyển cho Traefik, giữ nguyên header `Host`. Traefik nhìn `Host` để chọn Ingress, giống hệt khi request đến từ Caddy.
- Vậy hostname lạ có vào được không? Chỉ khi có DNS trỏ về tunnel, mà DNS chỉ do external-dns tạo cho host có trong Ingress. Cloudflare cũng chỉ nhận CNAME vào tunnel từ zone cùng tài khoản.
- `metrics`: cổng `2000` có `/ready` cho liveness probe.

Deployment chạy **2 replica** với `topologySpreadConstraints` để rải sang 2 node. Mỗi Pod là một connector, giống hai connector ở chương 4, chết một vẫn còn một.

Traefik cũng cần tin header `X-Forwarded-*` từ Pod cloudflared, nên `trustedIPs` trong `platform/traefik/values.yaml` có thêm dải Pod `10.42.0.0/16`. Nhờ vậy app biết request gốc là HTTPS và thấy IP thật của người dùng.

## Bước 3: API token cho external-dns

Trên dashboard Cloudflare: **My Profile → API Tokens → Create Token → Create Custom Token**.

| Mục | Giá trị | Vì sao |
|---|---|---|
| Permissions | `Zone` · `DNS` · `Edit` | Tạo, sửa, xóa record |
| | `Zone` · `Zone` · `Read` | Liệt kê zone để biết domain nào thuộc tài khoản |
| Zone Resources | Include · Specific zone · `quocdinh.dev`, `vivu.dev` | Token lộ thì cũng chỉ đụng được 2 zone này |

Chọn đúng từng zone thay vì "All zones": thêm domain mới thì sửa token, hơi phiền nhưng an toàn hơn.

```powershell
cd ops/kubernetes/platform/external-dns/secret
copy cloudflare-api-token.example.yaml cloudflare-api-token.sops.yaml
# điền token thay <CLOUDFLARE_API_TOKEN>
sops -e -i cloudflare-api-token.sops.yaml
```

## Bước 4: external-dns đọc Ingress

```yaml
provider:
  name: cloudflare
sources:
- ingress
policy: sync
registry: txt
txtOwnerId: homelab-k3s
domainFilters:
- quocdinh.dev
- vivu.dev
extraArgs:
- --cloudflare-proxied
- --default-targets=<TUNNEL_ID>.cfargotunnel.com
- --force-default-targets
```

- `sources: ingress`: chỉ đọc Ingress. Service LoadBalancer có IP nội bộ, không cần ra Internet.
- `domainFilters`: zone được phép đụng tới. Host `*.apps.home.lab` không nằm trong danh sách nên bị bỏ qua, một Ingress có cả host nội bộ lẫn public vẫn đúng.
- `policy: sync`: tạo, sửa và **xóa**. Xóa host khỏi Ingress, record trên Cloudflare biến mất.
- `registry: txt` + `txtOwnerId`: mỗi record external-dns tạo đi kèm một TXT ghi "của `homelab-k3s`". Nó chỉ xóa record có TXT này, nên `pve.quocdinh.dev` tạo từ dashboard an toàn.
- `--cloudflare-proxied`: bật đám mây cam. CNAME vào `cfargotunnel.com` chỉ chạy khi proxied.
- `--default-targets` + `--force-default-targets`: Traefik ghi IP `10.10.50.200` vào status của Ingress. Không có hai cờ này, external-dns sẽ tạo A record trỏ về IP nội bộ, vô dụng từ ngoài. Hai cờ ép mọi record thành CNAME về tunnel.

Thêm domain thứ ba: thêm vào `domainFilters` và thêm zone đó vào token.

## Bước 5: public một app

Đây là phần thưởng cho mọi bước ở trên. Trong `ops/kubernetes/apps/nginx-demo/values.yaml`:

```yaml
ingress:
  enabled: true
  className: traefik
  hosts:
  - host: nginx-demo.quocdinh.dev   # public
    paths:
    - path: /
      pathType: Prefix
  - host: nginx-demo.apps.home.lab  # nội bộ
    paths:
    - path: /
      pathType: Prefix
```

Commit, push. Chuyện xảy ra tiếp theo:

1. Argo CD cập nhật Ingress.
2. external-dns thấy host mới thuộc `quocdinh.dev`, tạo CNAME `nginx-demo` → `<TUNNEL_ID>.cfargotunnel.com` và TXT đi kèm.
3. Người dùng mở `https://nginx-demo.quocdinh.dev`: Cloudflare cấp HTTPS, đẩy vào tunnel, Pod cloudflared chuyển cho Traefik, Traefik chuyển cho nginx.

Xem external-dns làm gì:

```bash
kubectl -n external-dns logs deploy/external-dns
```

Thấy dòng `CREATE` cho `nginx-demo.quocdinh.dev` là xong. Kiểm tra từ ngoài: `nslookup nginx-demo.quocdinh.dev 1.1.1.1` trả về IP của Cloudflare.

Muốn `nhatky.vivu.dev`? Chỉ cần một dòng `host: nhatky.vivu.dev` trong Ingress của app đó.

:::warning App có trang quản trị
external-dns chỉ tạo DNS, không bật Cloudflare Access. App có giao diện quản trị phải có đăng nhập riêng hoặc Access policy trước khi thêm host public.
:::

## Thứ tự triển khai

Argo CD sync theo thứ tự trong Git, nhưng KSOPS cần có trước thì Secret mới giải mã được:

1. Tạo Secret `sops-age` bằng tay (bước 1).
2. Commit `.sops.yaml`, values Argo CD có KSOPS, hai file `*.sops.yaml` đã mã hóa, Tunnel ID trong config. Push.
3. Argo CD cập nhật repo-server, rồi sync `external-dns` và `cloudflared`. Lượt sync đầu có thể báo lỗi `ksops` khi repo-server chưa kịp khởi động lại, Argo CD tự thử lại.
4. Dashboard Cloudflare → Zero Trust → Networks → Tunnels: `homelab-k3s` có 2 connector **Healthy**.

## Đi tiếp từ đây

- **OpenTofu cho Cloudflare**: đưa tunnel cũ, record `pve`, `auth`, Immich và Access policy vào `ops/tofu/cloudflare`, để cả phần ngoài cluster cũng nằm trong Git.
- **Dọn tunnel cũ**: khi app nào chuyển vào K3s thì đi qua `homelab-k3s`, tunnel cũ chỉ còn cho dịch vụ ngoài cluster. Tắt connector trên Dell.
- **Cloudflare Access cho app**: kết hợp Keycloak làm nhà cung cấp đăng nhập.
- **SOPS cho Ansible và OpenTofu**: cùng một key age, mọi secret trong repo đi chung một đường.
