---
sidebar_position: 16
title: 16. Cloudflare bằng OpenTofu và đăng nhập bằng Keycloak
---

# 16. Cloudflare bằng OpenTofu, đăng nhập bằng Keycloak

Ở [chương 15](./public-apps-gitops.md), app trong K3s đã tự có tên miền chỉ bằng một dòng trong Ingress. Nhưng nhìn lại dashboard Cloudflare, vẫn còn cả một vùng được click tay: tunnel cũ với `pve`, `auth`, Immich, vài hostname test từ hồi đầu, policy Access cho Proxmox. Không ai nhớ hết chúng được tạo lúc nào, và nếu lỡ tay xóa một dòng thì cũng không có gì để khôi phục.

Chương này đưa nốt phần đó vào Git bằng **OpenTofu**, dọn tunnel cũ cho gọn, và thay mã OTP qua email bằng một trang đăng nhập thật: **Keycloak**.

## Bức tranh sau chương này

| Phần | Ai quản lý | Ở đâu trong repo |
|---|---|---|
| DNS + tunnel cho app K3s | external-dns, cloudflared trong cluster | `ops/kubernetes/platform/` |
| Tunnel cũ, DNS `pve`/`auth`/Immich | OpenTofu | `ops/tofu/cloudflare/tunnel.tf`, `dns.tf` |
| Cloudflare Access, IdP | OpenTofu | `ops/tofu/cloudflare/access.tf` |
| Người dùng, client đăng nhập | Keycloak (giao diện web) | 🚧 sau này `ops/tofu/keycloak/` |

```mermaid
flowchart LR
  USER@{ device: "user", label: "<b>Người dùng</b>" }
  CF@{ device: "cloudflare:64", label: "<b>Cloudflare Access</b>" }
  subgraph LAB["HOMELAB"]
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b><br/>10.10.50.111" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b>" }
    KC@{ device: "keycloak", label: "<b>Keycloak</b><br/>auth.quocdinh.dev" }
    PVE@{ device: "proxmox", label: "<b>Proxmox</b>" }
  end
  USER e1@-->|1. mở pve.quocdinh.dev| CF
  CF e2@-->|2. chuyển sang đăng nhập| KC
  KC e3@-->|3. trả token| CF
  CF e4@-->|4. cho qua| CFD
  CFD e5@--> CADDY
  CADDY e6@--> PVE
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  e6@{ animate: true }
  class e1,e2,e3,e4 ePublic
  class e5,e6 eLab
  class LAB zLab
```

## Vì sao lại OpenTofu, không phải external-dns?

external-dns giỏi một việc: nhìn Ingress, tạo DNS. Nhưng Proxmox, Keycloak, Immich không có Ingress nào, chúng nằm ngoài cluster. Và Access policy, IdP, cấu hình tunnel không phải DNS. Đây đúng là việc của lớp hạ tầng trong `ops/`: OpenTofu nói chuyện với API Cloudflare, mọi thứ khai báo bằng code.

Cách OpenTofu làm việc khác Argo CD một chút, và hiểu điều này sẽ tránh được nhiều bất ngờ:

- **Code** mô tả trạng thái muốn có.
- **State** ghi nhớ "tài nguyên trong code ứng với ID nào trên Cloudflare".
- **Plan** so code với thực tế, liệt kê sẽ tạo `+`, sửa `~`, xóa `-` hay tạo lại `-/+` cái gì.
- **Apply** làm đúng như plan.

Không có ai chạy liên tục như Argo CD: OpenTofu chỉ hành động khi mình chạy `apply`. Vì vậy luôn đọc kỹ plan, nhất là dòng `-` và `-/+`.

## Bước 1: xem tunnel cũ đang có gì

Trước khi viết code cho một thứ đã tồn tại, phải biết nó đang trông thế nào. Tunnel cũ được tạo trên dashboard, nên cấu hình nằm trên Cloudflare. Hỏi API là cách nhanh nhất để thấy đủ (các lệnh đầy đủ ở `ops/tofu/cloudflare/README.md`, mục "Tìm ID để import"):

```powershell
(Invoke-RestMethod "$api/accounts/<ACCOUNT_ID>/cfd_tunnel/<OLD_TUNNEL_ID>/configurations" -Headers $h).result.config.ingress
```

Kết quả là danh sách `hostname` → `service`. Với mỗi dòng, tự hỏi: còn dùng không? Dòng nào là service test thì ghi lại, lát nữa để OpenTofu dọn giúp.

## Bước 2: Keycloak sẵn sàng làm trang đăng nhập

### Hoạt động thế nào

Cloudflare Access không tự giữ danh sách người dùng. Nó hỏi một **IdP** (Identity Provider): "người này là ai?". Có thể là mã OTP qua email, Google, GitHub, hoặc một máy chủ OpenID Connect (OIDC) của riêng mình. Keycloak là máy chủ OIDC mã nguồn mở. Lợi ích của việc dùng Keycloak thay vì OTP:

- Một tài khoản cho mọi thứ: Proxmox qua Access hôm nay, Argo CD, Grafana, Immich (OIDC) sau này.
- Có 2FA (TOTP, passkey), chính sách mật khẩu, khóa tài khoản khi đăng nhập sai nhiều lần.
- Không phụ thuộc hộp thư mỗi lần đăng nhập.

Luồng OIDC: người dùng mở `pve.quocdinh.dev` → Access chuyển sang `auth.quocdinh.dev` → đăng nhập ở Keycloak → Keycloak chuyển về `https://<TEAM_NAME>.cloudflareaccess.com/cdn-cgi/access/callback` kèm một mã → Access đổi mã lấy token, đọc email, so với policy.

### Cho Keycloak biết nó đứng sau proxy

Keycloak nằm sau Cloudflare và Caddy, nhận HTTP nhưng người dùng thấy HTTPS. Nếu không nói cho nó biết, nó sẽ tạo link `http://10.10.50.50:8080/...` và đăng nhập hỏng. Keycloak chạy bằng Docker trong LXC `10.10.50.50`, cấu hình qua biến môi trường trong `docker-compose.yml`:

```yaml
services:
  keycloak:
    image: quay.io/keycloak/keycloak:<VERSION>
    command: start
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      KC_HTTP_ENABLED: "true"
      KC_PROXY_HEADERS: xforwarded
      KC_HOSTNAME_STRICT: "false"
      KC_BOOTSTRAP_ADMIN_USERNAME: admin
      KC_BOOTSTRAP_ADMIN_PASSWORD: <PASSWORD>   # chỉ dùng lần đầu, đổi ngay sau khi đăng nhập
```

- `command: start`: chế độ production. Chế độ này mặc định **tắt** cổng HTTP, chỉ mở HTTPS 8443.
- `KC_HTTP_ENABLED`: mở lại cổng HTTP 8080 cho Caddy gọi vào. Thiếu dòng này, Caddy gọi `:8080` không ai trả lời và người dùng thấy lỗi 502.
- `ports: "8080:8080"`: đưa cổng của container ra địa chỉ của LXC, để Caddy ở `10.10.50.20` gọi được `10.10.50.50:8080`. Không ghi `127.0.0.1:8080:8080`, vì như vậy chỉ chính LXC gọi được.
- `KC_PROXY_HEADERS=xforwarded`: tin header `X-Forwarded-*` từ Caddy, nhờ đó Keycloak biết người dùng đang ở `https://auth.quocdinh.dev` hay `https://auth.home.lab`.
- `KC_HOSTNAME_STRICT=false`, và không đặt `KC_HOSTNAME`: Keycloak lấy tên miền theo từng request, nên cả tên public lẫn `auth.home.lab` đều dùng được. Nếu ghi cứng `KC_HOSTNAME=https://auth.quocdinh.dev`, mọi truy cập bằng tên nội bộ sẽ bị chuyển sang tên public.

Kiểm tra từ LXC Caddy: `curl -sI http://10.10.50.50:8080/realms/master` phải trả `HTTP/1.1 200`.

Mỗi tên miền là một *issuer* khác nhau trong token. Cloudflare Access và mọi app OIDC luôn dùng `auth.quocdinh.dev`, còn `auth.home.lab` để vào trang quản trị từ trong nhà hoặc qua Tailscale. Caddy có thêm site `auth.home.lab` với `tls internal`.

Xem phiên bản bằng `bin/kc.sh --version`. Bản cũ hơn 25 dùng `proxy=edge` thay cho `proxy-headers`. Khởi động lại Keycloak sau khi sửa.

### Realm, người dùng và client

Vào `https://auth.home.lab/admin` (từ trong nhà hoặc qua Tailscale) bằng tài khoản admin:

1. **Tạo realm `homelab`**. Realm `master` chỉ để quản trị Keycloak, người dùng thật nằm ở realm riêng.
2. **Users → Add user**: username, email, bật **Email verified**. Tab **Credentials** đặt mật khẩu. Nên bật thêm OTP: **Required user actions → Configure OTP**.
3. **Clients → Create client**:
   - Client type `OpenID Connect`, Client ID `cloudflare-access`.
   - **Client authentication: On** (client có secret, vì Cloudflare là máy chủ, giữ được bí mật).
   - Authentication flow: chỉ **Standard flow**.
   - **Valid redirect URIs**: `https://<TEAM_NAME>.cloudflareaccess.com/cdn-cgi/access/callback`. `<TEAM_NAME>` xem ở Zero Trust → Settings → Custom Pages.
4. Tab **Credentials** của client: chép **Client secret**, lát nữa đưa vào `secrets.sops.yaml`.

### Chỉ public những gì Internet cần

Người ngoài chỉ cần hai thứ ở Keycloak: trang đăng nhập và các endpoint OIDC, đều nằm dưới `/realms/homelab/...`, cộng với CSS, JS ở `/resources/...`. Trang quản trị `/admin` và realm `master` (nơi tài khoản admin đăng nhập) không có lý do gì phải ra Internet. Để chúng public là mời bot thử mật khẩu admin cả ngày.

Cách gọn nhất là chặn ngay ở Caddy, trong site public:

```
http://auth.quocdinh.dev {
	@internal_only path /admin /admin/* /realms/master /realms/master/*
	respond @internal_only 404

	reverse_proxy 10.10.50.50:8080 { ... }
}
```

- `@internal_only`: một *matcher* có tên, khớp các đường dẫn liệt kê sau `path`. `/admin` và `/admin/*` phủ cả giao diện lẫn admin REST API.
- `respond @internal_only 404`: trả 404 luôn, request không bao giờ tới Keycloak. Dùng 404 thay vì 403 để bên ngoài không biết trang đó có tồn tại.
- Site `auth.home.lab` không có hai dòng này, nên từ trong nhà hoặc qua Tailscale vẫn quản trị bình thường.

Có thể dùng Cloudflare Access để chặn `/admin` thay cho Caddy, nhưng như vậy trang quản trị vẫn mở ra Internet sau một lớp đăng nhập. Chặn hẳn ở Caddy đơn giản hơn, và quản trị đã có Tailscale lo.

## Bước 3: chuẩn bị OpenTofu

### Cài đặt và token

```powershell
winget install OpenTofu.Tofu
```

Token cho OpenTofu cần nhiều quyền hơn token của external-dns, nên tạo riêng. Token nào lộ thì chỉ phần đó bị ảnh hưởng:

| Phạm vi | Quyền | Để làm gì |
|---|---|---|
| Account | `Cloudflare Tunnel` · `Edit` | Cấu hình ingress tunnel cũ |
| Account | `Access: Apps and Policies` · `Edit` | App, policy |
| Account | `Access: Organizations, Identity Providers, and Groups` · `Edit` | IdP Keycloak, OTP |
| Zone (`quocdinh.dev`, `vivu.dev`) | `DNS` · `Edit`, `Zone` · `Read` | CNAME cho dịch vụ ngoài K3s |

### State để ở đâu

State chứa ID của mọi tài nguyên, và cả secret (client secret Keycloak). Không được vào Git. Có vài chỗ cất:

| Nơi cất | Ưu | Nhược |
|---|---|---|
| File trên PC | Đơn giản nhất | Chỉ chạy được từ PC, PC hỏng là mất |
| **PostgreSQL LXC `.25`** | Có sẵn trong homelab, PC (qua Tailscale) và runner GitHub Actions đều tới được, có khóa chống chạy đồng thời | Postgres chưa có backup |
| Cloudflare R2 / S3 | Ở ngoài nhà | Cần thẻ thanh toán, thêm một tài khoản |

PostgreSQL là lựa chọn cân bằng nhất. Rủi ro "chưa có backup" được giảm bởi hai điều: state được **mã hóa** bằng passphrase trước khi ghi, và nếu mất state thì vẫn dựng lại được bằng import như bước 4.

Trên LXC PostgreSQL:

```sql
CREATE ROLE tofu LOGIN PASSWORD '<PASSWORD>';
CREATE DATABASE tofu_state OWNER tofu;
```

Trong `pg_hba.conf` cho phép mạng HOMELAB (máy đi qua Tailscale cũng hiện ra với IP của subnet router `10.10.50.40`):

```
host  tofu_state  tofu  10.10.50.0/24  scram-sha-256
```

Mỗi thư mục OpenTofu dùng một schema riêng trong database này (`schema_name = "cloudflare"` trong `versions.tf`), sau này `proxmox`, `mikrotik` dùng chung database mà không đụng nhau.

### Mã hóa state

```hcl
encryption {
  key_provider "pbkdf2" "main" {
    passphrase = var.state_passphrase
  }
  method "aes_gcm" "main" {
    keys = key_provider.pbkdf2.main
  }
  state {
    method   = method.aes_gcm.main
    enforced = true
  }
}
```

- `pbkdf2`: biến passphrase thành key mã hóa.
- `aes_gcm`: thuật toán mã hóa.
- `enforced = true`: thiếu passphrase thì OpenTofu từ chối chạy, không bao giờ lỡ tay ghi state dạng thô.

Đây là tính năng riêng của OpenTofu, Terraform không có.

### Secret đi vào bằng cách nào

Mọi secret nằm trong một file `ops/tofu/cloudflare/secrets.sops.yaml`, mã hóa bằng cùng key age ở chương 15:

```powershell
cd ops/tofu/cloudflare
copy secrets.example.yaml secrets.sops.yaml
# điền token, chuỗi kết nối, passphrase, client secret Keycloak, email
sops -e -i secrets.sops.yaml
```

Script `ops/tofu/load-secrets.ps1` giải mã và đặt biến môi trường mà từng thành phần tự đọc: `CLOUDFLARE_API_TOKEN` cho provider, `PG_CONN_STR` cho backend, `TF_VAR_*` cho biến. Không có secret nào nằm trong file `.tf`. Email cũng được giữ trong secret, vì repo public.

```powershell
. ops/tofu/load-secrets.ps1 ops/tofu/cloudflare
tofu -chdir=ops/tofu/cloudflare init
```

## Bước 4: import, rồi plan cho tới khi khớp

Tài nguyên đã tồn tại trên Cloudflare. Nếu chỉ viết code rồi apply, OpenTofu sẽ cố tạo mới và Cloudflare báo trùng. **Import** nói với OpenTofu: "cái này đã có, ID là X, từ giờ anh quản lý nó".

1. Điền `locals.tf`: Account ID, Tunnel ID cũ, team name, hostname Immich, IP Dell. Hostname test cũng thêm vào `public_services` để import luôn.
2. Lấy Zone ID và Record ID (README, mục "Tìm ID để import"), điền vào `imports.tf`.
3. Chạy plan:

```powershell
tofu -chdir=ops/tofu/cloudflare plan
```

Đọc plan theo thứ tự ưu tiên:

- `will be imported` không kèm thay đổi: code khớp thực tế. Tốt.
- `will be imported` kèm `~ update in-place`: code khác thực tế. Xem từng dòng: nếu thực tế mới đúng thì sửa code cho khớp, nếu code mới đúng thì cứ để.
- `must be replaced` hoặc `will be destroyed`: dừng lại, đọc kỹ. Với tunnel và DNS, thay thế nghĩa là gián đoạn.

Lặp lại sửa code, plan, cho tới khi plan chỉ còn những thay đổi mình thật sự muốn: tạo IdP Keycloak, gắn Keycloak vào app Proxmox. Đây là kỹ năng quan trọng nhất khi đưa hạ tầng có sẵn vào code.

## Bước 5: apply và thử đăng nhập

```powershell
tofu -chdir=ops/tofu/cloudflare apply
```

OpenTofu in lại plan và chờ gõ `yes`. Sau khi xong:

1. Zero Trust → Settings → Authentication → **Keycloak → Test**. Thấy trang Keycloak rồi quay về với email của mình là OIDC đã thông.
2. Mở `pve.quocdinh.dev` trong cửa sổ ẩn danh: chọn Keycloak, đăng nhập, vào được Proxmox.
3. Mở `auth.quocdinh.dev/admin`: phải ra 404. Trang quản trị chỉ vào được qua `auth.home.lab`.

Thành công thì xóa `imports.tf`, chạy `plan` lần nữa: phải ra `No changes`.

Từ giờ, muốn đổi gì trên phần này của Cloudflare thì sửa code và `apply`, không click trên dashboard. Click tay sẽ bị lần apply sau ghi đè.

## Bước 6: dọn tunnel cũ

### Bỏ service test

Service test đã được import ở bước 4. Giờ chỉ cần xóa dòng của chúng khỏi `public_services` rồi plan:

```
- cloudflare_dns_record.public["test"] will be destroyed
~ cloudflare_zero_trust_tunnel_cloudflared_config.homelab will be updated in-place
```

OpenTofu xóa cả record DNS lẫn route trong tunnel, không sót thứ gì. Đây là lợi ích của việc import trước rồi mới xóa, thay vì xóa tay trên dashboard.

### Tắt connector trên Dell

Tunnel cũ đang có hai connector: LXC `10.10.50.111` và Dell. Dell chạy bằng Wi-Fi, có thể sleep, và sắp tới thuộc mạng WORK bị firewall tách khỏi HOMELAB. Một connector trên LXC là đủ, và đáng tin hơn.

Trước khi tắt, kiểm tra:

1. Zero Trust → Networks → Tunnels → tunnel cũ: connector LXC **Healthy**.
2. Từ LXC `.111`, mọi origin trong `public_services` đều tới được: `curl -I http://10.10.50.20` và `curl -I http://<DELL_IP>:2283` (Immich).

Trên Dell:

```bash
sudo systemctl disable --now cloudflared
```

- `disable`: không tự chạy lại khi khởi động.
- `--now`: dừng luôn bây giờ.

Nếu connector chạy bằng Docker thì `docker stop` và xóa container, kèm `restart: unless-stopped` trong compose.

Mở lại `pve.quocdinh.dev` và Immich để chắc mọi thứ vẫn chạy. Dashboard giờ chỉ còn một connector.

:::warning Immich và firewall
Immich vẫn nằm trên Dell (WORK). Khi bật firewall tách mạng, phải mở `10.10.50.111 → <DELL_IP>:2283`, như trong [chính sách firewall](../reference/firewall-policy.md).
:::

## Đi tiếp từ đây

- **Keycloak bằng code**: realm, client, người dùng khai báo trong `ops/tofu/keycloak` với provider `keycloak/keycloak`, client secret tự sinh và truyền thẳng sang `ops/tofu/cloudflare`.
- **Plan khi mở PR, apply khi merge**: chạy OpenTofu trên runner GitHub Actions trong HOMELAB, giống workflow của Caddy ở chương 14. Runner tới được PostgreSQL, nên state dùng chung không cần sửa gì.
- **Access cho app trong K3s**: thêm `cloudflare_zero_trust_access_application` cho những app có trang quản trị, dùng chung IdP Keycloak.
- **Đăng nhập thẳng bằng OIDC**: Argo CD, Proxmox, Immich đều hỗ trợ OIDC, có thể nối trực tiếp vào Keycloak để có một tài khoản cho mọi thứ.
