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

### Một vòng làm việc của external-dns

external-dns không chạy theo kiểu "nhận lệnh rồi làm". Nó là một vòng lặp so sánh: mỗi phút một lần (và ngay khi có Ingress thay đổi, nhờ `triggerLoopOnEvent`), nó tự hỏi "DNS **nên** trông thế nào" rồi so với "DNS **đang** thế nào" trên Cloudflare, và chỉ sửa phần chênh lệch. Đây cũng là tư duy của Argo CD, chỉ khác là đích đến là Cloudflare chứ không phải cluster.

```mermaid
sequenceDiagram
  autonumber
  participant G as 🐙 Git
  participant A as 🚀 Argo CD
  participant K as ☸️ Kubernetes API
  participant E as 🔁 external-dns
  participant C as ☁️ Cloudflare API
  G->>A: push: Ingress có host nginx-demo.quocdinh.dev
  A->>K: apply Ingress
  K-->>E: sự kiện: Ingress thay đổi (watch)
  E->>K: liệt kê mọi Ingress, lấy danh sách host
  Note over E: Lọc theo domainFilters<br/>bỏ *.apps.home.lab<br/>target = TUNNEL_ID.cfargotunnel.com
  E->>C: liệt kê record + TXT trong zone quocdinh.dev, vivu.dev
  Note over E: So sánh "nên có" với "đang có"<br/>lập kế hoạch CREATE / UPDATE / DELETE
  E->>C: CREATE CNAME nginx-demo → tunnel (proxied)
  E->>C: CREATE TXT cname-nginx-demo "owner=homelab-k3s"
  Note over E: Ngủ tới vòng sau (1 phút)<br/>hoặc tới sự kiện kế tiếp
```

Bước quan trọng nhất là bước 7: quyết định làm gì với từng hostname. Ở đây TXT "chủ sở hữu" đóng vai trò cái khóa:

```mermaid
flowchart TD
  H["Host trong Ingress<br/>vd. nginx-demo.quocdinh.dev"] --> F{"Thuộc domainFilters?"}
  F -- Không --> S1["Bỏ qua<br/>(vd. *.apps.home.lab)"]
  F -- Có --> R{"Cloudflare đã có<br/>record cùng tên?"}
  R -- Chưa --> C["CREATE CNAME → tunnel<br/>+ TXT owner=homelab-k3s"]
  R -- Có --> O{"TXT owner<br/>= homelab-k3s?"}
  O -- Có --> U["UPDATE nếu target khác<br/>không thì để yên"]
  O -- Không --> S2["Bỏ qua, không ghi đè<br/>(record tạo tay)"]
  X["Host biến mất khỏi Ingress"] --> O2{"TXT owner<br/>= homelab-k3s?"}
  O2 -- Có --> D["DELETE CNAME + TXT"]
  O2 -- Không --> S3["Để yên"]
```

Nhánh "Bỏ qua, không ghi đè" là lý do nếu trên dashboard đã có sẵn một record `nginx-demo` tạo tay từ trước, external-dns sẽ im lặng không làm gì, log cũng chẳng báo lỗi. Nó không biết record đó có phải của ai đang dùng không, nên chọn cách an toàn: không đụng vào. Muốn external-dns tiếp quản thì xóa record tay đi, vòng sau nó tự tạo lại kèm TXT của mình.

Cái TXT `cname-nginx-demo.quocdinh.dev` trông hơi thừa, nhưng nhờ nó mà `policy: sync` dám xóa: external-dns chỉ xóa những gì có "chữ ký" của chính nó, nên `pve.quocdinh.dev` hay record email của domain luôn an toàn.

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

Thấy dòng `CREATE` cho `nginx-demo.quocdinh.dev` là xong. Log chỉ in khi có thay đổi: nếu record đã được tạo từ vòng trước, chỉ thấy `All records are already up to date`. Cách chắc nhất là hỏi DNS từ ngoài: `Resolve-DnsName nginx-demo.quocdinh.dev -Server 1.1.1.1` trả về IP của Cloudflare.

Muốn `nhatky.vivu.dev`? Chỉ cần một dòng `host: nhatky.vivu.dev` trong Ingress của app đó.

:::warning App có trang quản trị
external-dns chỉ tạo DNS, không bật Cloudflare Access. App có giao diện quản trị phải có đăng nhập riêng hoặc Access policy trước khi thêm host public.
:::

## Hành trình của một request

App đã lên, giờ thử đi theo một request từ lúc gõ `https://nginx-demo.quocdinh.dev` cho tới khi trang hiện ra. Hiểu đường đi này thì khi có lỗi sẽ biết ngay nên nhìn vào chặng nào.

Nhìn tổng thể trước, request đi qua những chặng nào:

```mermaid
flowchart LR
  USER@{ device: "user", label: "<b>Trình duyệt</b><br/>nginx-demo.quocdinh.dev" }
  DNS@{ device: "dns", label: "<b>DNS</b><br/>trả IP Cloudflare" }
  CF@{ device: "cloudflare:64", label: "<b>Cloudflare edge</b><br/>TLS · Access · cache" }
  subgraph K3S["K3s · HOMELAB"]
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b><br/>2 Pod · ns cloudflared" }
    TRF@{ device: "traefik", label: "<b>Traefik</b><br/>traefik.traefik.svc:80" }
    APP@{ device: "kubernetes", label: "<b>nginx-demo</b><br/>Pod 10.42.x.x" }
  end
  USER e1@-->|1. hỏi tên| DNS
  USER e2@-->|2. HTTPS| CF
  CFD e3@-.->|0. mở sẵn tunnel ra ngoài| CF
  CF e4@-->|3. request qua tunnel| CFD
  CFD e5@-->|4. HTTP + Host| TRF
  TRF e6@-->|5. khớp Ingress| APP
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  e6@{ animate: true }
  class e1,e2,e4 ePublic
  class e3 ePublic
  class e5,e6 eK8s
  class K3S zLab
```

Mũi tên nét đứt (0) là điểm mấu chốt: kết nối tunnel do cloudflared **chủ động mở ra** Cloudflare từ trước. Khi có request (3), Cloudflare chỉ việc gửi ngược xuống trên kết nối đã có, nên nhà mình không cần mở cổng nào.

Rồi đi chi tiết theo thời gian:

```mermaid
sequenceDiagram
  autonumber
  participant B as 🧑‍💻 Trình duyệt
  participant D as 📖 DNS resolver
  participant CF as ☁️ Cloudflare edge
  participant T as 🚇 cloudflared Pod
  participant TR as 🔀 Traefik
  participant N as 📦 nginx Pod
  Note over T,CF: Từ trước: mỗi Pod cloudflared đã tự mở<br/>kết nối ra Cloudflare (outbound, QUIC)
  B->>D: nginx-demo.quocdinh.dev là IP nào?
  D-->>B: IP anycast của Cloudflare (104.x / 172.67.x)
  B->>CF: TLS handshake (chứng chỉ *.quocdinh.dev)
  B->>CF: GET / , Host: nginx-demo.quocdinh.dev
  Note over CF: Record là CNAME → TUNNEL_ID.cfargotunnel.com<br/>(Access, WAF, cache nếu có, chạy ở đây)
  CF->>T: đẩy request xuống tunnel homelab-k3s
  Note over T: Luật ingress duy nhất:<br/>http://traefik.traefik.svc:80<br/>thêm X-Forwarded-Proto: https, Cf-Connecting-IP
  T->>TR: HTTP, giữ nguyên Host
  Note over TR: Host khớp Ingress nginx-demo<br/>→ Service nginx-demo → Pod 10.42.x.x
  TR->>N: HTTP tới IP của Pod
  N-->>TR: 200 OK + HTML
  TR-->>T: 200 OK
  T-->>CF: qua tunnel
  CF-->>B: HTTPS 200, trang hiện ra
```

Đi qua từng chặng:

1. **DNS (bước 1, 2).** Vì record bật proxy, Cloudflare không trả về CNAME `cfargotunnel.com` mà trả IP của chính nó. Người ngoài không bao giờ thấy IP nhà mình, và cũng không có IP nào để thấy: nhà mình không mở cổng nào.
2. **TLS ở edge (bước 3, 4).** HTTPS kết thúc ở Cloudflare bằng chứng chỉ Universal SSL `*.quocdinh.dev`. Đó là lý do tên phải một cấp.
3. **Vào tunnel (bước 5).** Cloudflare nhìn record, biết hostname này thuộc tunnel `homelab-k3s`, và đẩy request xuống một trong các kết nối mà Pod cloudflared đã mở sẵn từ trước. Chiều kết nối là **từ trong ra**, nên MikroTik không cần port-forward. Có 2 Pod, Cloudflare chọn Pod nào còn sống.
4. **cloudflared → Traefik (bước 6).** Chỉ có một luật: mọi thứ tới `traefik.traefik.svc.cluster.local:80`. CoreDNS trong cluster phân giải tên Service, request đi thẳng trong mạng Pod, không ra LAN, không qua Caddy hay MetalLB.
5. **Traefik → Pod (bước 7).** Traefik đọc header `Host`, tìm Ingress có host đó (ở namespace `nginx-demo`), rồi gửi thẳng tới IP Pod sau Service. Nhờ `trustedIPs` có `10.42.0.0/16`, Traefik tin header `X-Forwarded-Proto: https` từ cloudflared, app biết người dùng đang dùng HTTPS.
6. **Đường về (bước 8 tới 11)** đi ngược lại đúng con đường đó, qua chính kết nối tunnel.

So với đường nội bộ `nginx-demo.apps.home.lab` (MikroTik DNS → Caddy → Traefik VIP `10.10.50.200` → Pod), hai đường chỉ gặp nhau ở Traefik. Một Ingress phục vụ cả hai.

| Triệu chứng | Chặng nghi ngờ | Kiểm tra |
|---|---|---|
| Không phân giải được tên | DNS, external-dns | `Resolve-DnsName nginx-demo.quocdinh.dev -Server 1.1.1.1`, log external-dns |
| Lỗi Cloudflare 1033 | Tunnel không có connector | `kubectl -n cloudflared get pods`, dashboard Tunnels |
| Lỗi 502 / 504 từ Cloudflare | cloudflared không tới được Traefik | `kubectl -n cloudflared logs deploy/cloudflared` |
| Trang 404 của Traefik | Host không khớp Ingress nào | `kubectl -n nginx-demo get ingress` |
| 503 từ Traefik | Service không có Pod sẵn sàng | `kubectl -n nginx-demo get pods,endpoints` |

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
