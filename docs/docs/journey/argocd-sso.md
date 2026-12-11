---
sidebar_position: 17
title: 17. Đăng nhập Argo CD bằng Keycloak
---

# 17. Đăng nhập Argo CD bằng Keycloak

Ở [chương 16](./cloudflare-opentofu.md), Keycloak đã thành trang đăng nhập cho Proxmox, đứng sau Cloudflare Access. Nhưng mỗi lần mở `argocd.home.lab` vẫn phải gõ tài khoản `admin` với mật khẩu lấy từ một Secret. Một tài khoản dùng chung, không biết ai đã bấm Sync, và mật khẩu thì nằm đâu đó trong ghi chú.

Chương này nối Argo CD thẳng vào Keycloak bằng **OpenID Connect (OIDC)**: bấm "Log in via Keycloak", đăng nhập một lần, và quyền trong Argo CD đi theo **nhóm** của người dùng trong Keycloak.

## Bức tranh

```mermaid
flowchart LR
  USER@{ device: "user", label: "<b>Trình duyệt</b>" }
  subgraph LAB["HOMELAB"]
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>argocd.home.lab" }
    ARGO@{ device: "argocd", label: "<b>Argo CD</b><br/>argocd-server" }
    KC@{ device: "keycloak", label: "<b>Keycloak</b><br/>realm homelab" }
  end
  CF@{ device: "cloudflare:64", label: "<b>Cloudflare</b><br/>auth.quocdinh.dev" }

  USER -->|"1. mở Argo CD"| CADDY --> ARGO
  ARGO -.->|"2. chuyển hướng"| USER
  USER -->|"3. đăng nhập"| CF --> KC
  KC -.->|"4. trả code về /auth/callback"| USER
  ARGO -->|"5. đổi code lấy token"| CF
```

Luồng này gọi là **Authorization Code flow**:

1. Trình duyệt mở `https://argocd.home.lab`, bấm **Log in via Keycloak**.
2. Argo CD chuyển trình duyệt sang `https://auth.quocdinh.dev/realms/homelab/...`, kèm `client_id=argocd` và địa chỉ quay về `https://argocd.home.lab/auth/callback`.
3. Người dùng đăng nhập ở Keycloak.
4. Keycloak chuyển trình duyệt về `/auth/callback` kèm một **code** dùng một lần.
5. `argocd-server` (chạy trong Pod) tự gọi Keycloak, đưa code cùng **client secret** để đổi lấy token. Trong token có tên, email và danh sách nhóm. Argo CD đọc nhóm, so với bảng phân quyền.

Có hai điểm đáng để ý ngay từ đầu:

- **Client secret** chỉ dùng ở bước 5, giữa máy chủ với máy chủ. Trình duyệt không bao giờ thấy nó. Đó là lý do client loại *confidential* an toàn hơn client *public* cho một ứng dụng có phần máy chủ như Argo CD.
- **Issuer phải giống nhau ở cả hai phía.** Trình duyệt thấy Keycloak ở `auth.quocdinh.dev`, nên Pod Argo CD cũng phải gọi đúng tên đó. Keycloak đang để `KC_HOSTNAME_STRICT=false`, nó ghi issuer vào token theo tên miền của request. Nếu Pod gọi `auth.home.lab` còn trình duyệt dùng `auth.quocdinh.dev`, token sẽ mang issuer khác và Argo CD từ chối.

### Vì sao không dùng Dex?

Chart Argo CD có sẵn **Dex**, một "người phiên dịch" đứng giữa Argo CD và các nguồn đăng nhập như GitHub, LDAP, SAML. Dex hữu ích khi nguồn đăng nhập không nói OIDC. Keycloak nói OIDC rất chuẩn, nên thêm Dex chỉ là thêm một Pod và một chỗ có thể hỏng. Values đã để `dex.enabled: false`, Argo CD sẽ nói chuyện trực tiếp với Keycloak.

## Bước 1: Chuẩn bị realm `homelab` trên Keycloak

Mọi thao tác quản trị làm ở `https://auth.home.lab/admin` (trong nhà hoặc qua Tailscale), vì trang quản trị trên `auth.quocdinh.dev` đã bị Caddy trả 404.

Nếu chưa có realm `homelab` (ở chương 16 có thể đã tạo cho Cloudflare Access):

1. Góc trên bên trái, ô chọn realm đang ghi **Keycloak** hoặc **master** → **Create realm**.
2. **Realm name**: `homelab`, **Enabled**: On → **Create**.

Realm `master` chỉ dùng để quản trị Keycloak. Người dùng thật và các ứng dụng nằm ở realm riêng, để sau này có lỡ cấu hình sai một client cũng không đụng tới tài khoản admin Keycloak.

Tạo người dùng của mình nếu chưa có: **Users → Add user**, điền **Username**, **Email**, bật **Email verified** → **Create**. Tab **Credentials → Set password**, tắt **Temporary** nếu không muốn bị bắt đổi mật khẩu ngay lần đầu.

## Bước 2: Tạo client `argocd`

Trong realm `homelab`: **Clients → Create client**.

**Trang General settings**

- **Client type**: `OpenID Connect`.
- **Client ID**: `argocd`. Tên này phải trùng với `clientID` trong values của Argo CD.
- **Name**: `Argo CD` (chỉ để hiển thị).
- **Next**.

**Trang Capability config**

- **Client authentication**: **On**. Đây là công tắc biến client thành loại confidential, Keycloak sẽ sinh client secret.
- **Authorization**: Off.
- **Authentication flow**: chỉ giữ **Standard flow** (chính là Authorization Code flow ở trên). Bỏ **Direct access grants**: kiểu đó cho phép ứng dụng nhận thẳng mật khẩu người dùng, Argo CD không cần.
- **PKCE Method**: để trống. PKCE dành cho client public, sẽ nói thêm ở cuối chương.
- **Next**.

**Trang Login settings**

| Ô | Giá trị | Ý nghĩa |
|---|---|---|
| Root URL | `https://argocd.home.lab` | Địa chỉ gốc của ứng dụng |
| Home URL | `https://argocd.home.lab/applications` | Link khi bấm vào ứng dụng từ trang tài khoản Keycloak |
| Valid redirect URIs | `https://argocd.home.lab/auth/callback` | Keycloak chỉ chịu trả code về đúng địa chỉ này |
| Valid post logout redirect URIs | `https://argocd.home.lab/*` | Nơi được phép quay về sau khi đăng xuất |
| Web origins | `https://argocd.home.lab` | Cho phép gọi từ trình duyệt ở origin này |

**Save**.

*Valid redirect URIs* là hàng rào quan trọng nhất của client. Nếu để `*`, ai đó có thể dựng một trang giả, dụ người dùng đăng nhập và nhận code về trang của họ. Ghi đúng một địa chỉ là chặt nhất.

Sau khi lưu, mở tab **Credentials** của client: ô **Client secret** chính là thứ Argo CD cần. Bấm biểu tượng copy, lát nữa dùng ở bước 5. Không dán nó vào ghi chú hay chat.

## Bước 3: Đưa nhóm vào token

Mặc định token của Keycloak không có danh sách nhóm. Argo CD cần nó để phân quyền, nên phải tạo một **client scope** chứa một **mapper**.

- **Client scope** là một gói thông tin có thể gắn vào token, ví dụ `email`, `profile`.
- **Mapper** nói cụ thể lấy dữ liệu gì của người dùng và ghi vào claim nào trong token.

Các bước:

1. **Client scopes → Create client scope**.
   - **Name**: `groups`.
   - **Type**: `None`.
   - **Protocol**: `OpenID Connect`.
   - **Include in token scope**: On.
   - **Save**.
2. Trong scope `groups` vừa tạo, tab **Mappers → Configure a new mapper → Group Membership**.
   - **Name**: `groups`.
   - **Token Claim Name**: `groups`.
   - **Full group path**: **Off**. Bật thì claim sẽ là `/argocd-admins` có dấu `/` ở đầu, tắt thì là `argocd-admins` gọn gàng, khớp với `policy.csv`.
   - **Add to ID token**, **Add to access token**, **Add to userinfo**: On.
   - **Save**.
3. Quay lại **Clients → argocd → tab Client scopes → Add client scope**, tick `groups`, bấm **Add → Default**.

*Default* nghĩa là token của client `argocd` lúc nào cũng có nhóm. *Optional* thì chỉ có khi ứng dụng xin scope `groups`. Values của Argo CD vẫn xin `groups` trong `requestedScopes`, nên chọn kiểu nào cũng chạy, nhưng Default là chắc chắn nhất.

## Bước 4: Tạo nhóm `argocd-admins`

1. **Groups → Create group**, **Name**: `argocd-admins` → **Create**.
2. **Users →** chọn tài khoản của mình **→ tab Groups → Join Group**, tick `argocd-admins` → **Join**.

Phân quyền theo nhóm thay vì theo từng người: sau này có thêm người, chỉ cần cho vào nhóm trong Keycloak, không phải sửa Git. Muốn có người chỉ được xem thì tạo thêm nhóm `argocd-viewers` và một dòng `g, argocd-viewers, role:readonly`.

## Bước 5: Cất client secret vào Git bằng SOPS

Argo CD có một cú pháp để đọc secret từ Secret Kubernetes: `$<tên-secret>:<key>`. Điều kiện là Secret đó phải có nhãn `app.kubernetes.io/part-of: argocd`. Nhờ vậy secret không phải nhét vào `argocd-secret` (Secret do chart Helm tạo ra và quản lý) mà nằm trong một Secret riêng, đi theo đường SOPS + KSOPS quen thuộc từ chương 15.

Thư mục `ops/kubernetes/platform/argocd-sso/`:

| File | Vai trò |
|---|---|
| `oidc-keycloak.example.yaml` | Mẫu Secret `argocd-oidc-keycloak`, chỉ có placeholder |
| `oidc-keycloak.sops.yaml` | Bản thật, đã mã hóa, tự tạo từ mẫu |
| `secret-generator.yaml` | Nhờ KSOPS giải mã file trên khi Argo CD render |
| `kustomization.yaml` | Đặt mọi thứ vào namespace `argocd` |

Application `ops/kubernetes/applications/argocd-sso.yaml` sync thư mục này. Root app tự nhặt nó lên, không cần `kubectl apply`.

Tạo file mã hóa (PowerShell, đứng ở gốc repo):

```powershell
cd ops/kubernetes/platform/argocd-sso
Copy-Item oidc-keycloak.example.yaml oidc-keycloak.sops.yaml
notepad oidc-keycloak.sops.yaml   # thay <CLIENT_SECRET> bằng secret vừa copy, xóa các dòng chú thích nếu muốn
sops -e -i oidc-keycloak.sops.yaml
```

- `sops -e -i`: mã hóa (`-e`) và ghi đè lên chính file đó (`-i`). SOPS tự tìm `.sops.yaml` ở gốc repo, theo luật cho `ops/kubernetes/` chỉ mã hóa phần `data`/`stringData`, nên `metadata` và nhãn vẫn đọc được trong Git.
- Mở lại file để chắc `clientSecret` đã thành `ENC[AES256_GCM,...]` trước khi commit.

## Bước 6: Cấu hình OIDC và phân quyền trong values

Argo CD tự quản lý chính nó, nên mọi thay đổi nằm ở `ops/kubernetes/bootstrap/argocd/values.yaml`:

```yaml
configs:
  cm:
    url: https://argocd.home.lab
    admin.enabled: true
    oidc.config: |
      name: Keycloak
      issuer: https://auth.quocdinh.dev/realms/homelab
      clientID: argocd
      clientSecret: $argocd-oidc-keycloak:clientSecret
      requestedScopes: ["openid", "profile", "email", "groups"]
      refreshTokenThreshold: 2m
      logoutURL: https://auth.quocdinh.dev/realms/homelab/protocol/openid-connect/logout?id_token_hint={{token}}&post_logout_redirect_uri={{logoutRedirectURL}}

  rbac:
    policy.csv: |
      g, argocd-admins, role:admin
    policy.default: ""
    scopes: "[groups]"
```

Từng dòng:

- `url`: địa chỉ người dùng thấy. Argo CD ghép nó với `/auth/callback` để ra redirect URI, nên phải khớp với ô Valid redirect URIs trong Keycloak. `argocd-server` chạy HTTP sau Caddy, nếu không ghi rõ `https://` thì redirect URI sẽ sai giao thức.
- `admin.enabled: true`: giữ tài khoản `admin` cục bộ làm **lối thoát khẩn cấp**. Keycloak nằm trên LXC, đi ra Internet qua Cloudflare. Khi Keycloak hỏng hoặc mất mạng, đây là cách duy nhất vào được Argo CD để sửa.
- `name`: chữ hiện trên nút, thành **Log in via Keycloak**.
- `issuer`: địa chỉ realm. Argo CD đọc `issuer` + `/.well-known/openid-configuration` để tự biết các endpoint đăng nhập, đổi token, khóa ký. Dùng tên public vì `auth.quocdinh.dev` có chứng chỉ hợp lệ của Cloudflare, Pod tin được ngay mà không cần thêm CA của Caddy.
- `clientSecret: $argocd-oidc-keycloak:clientSecret`: đọc key `clientSecret` trong Secret `argocd-oidc-keycloak`.
- `requestedScopes`: xin thêm `groups` để chắc có nhóm trong token.
- `refreshTokenThreshold: 2m`: access token của Keycloak sống 5 phút. Argo CD làm mới token khi còn dưới 2 phút, thay vì làm mới ở mọi request.
- `logoutURL`: khi bấm Log out, Argo CD chuyển sang Keycloak để kết thúc luôn phiên ở đó. Không có dòng này, bấm đăng xuất xong bấm đăng nhập là vào lại ngay, vì Keycloak vẫn nhớ mình.
- `policy.csv`: dòng `g, argocd-admins, role:admin` nghĩa là "nhóm `argocd-admins` được gán vai trò `role:admin`". `g` là viết tắt của group mapping.
- `policy.default: ""`: ai đăng nhập được Keycloak nhưng không thuộc nhóm nào trong `policy.csv` thì không có quyền gì. Để `role:readonly` thì mọi người trong realm đều xem được hết app, không nên cho realm dùng chung với Cloudflare Access.
- `scopes: "[groups]"`: chỉ cho Argo CD biết lấy nhóm từ claim `groups` trong token.

Chart Helm chỉ chạy template trên key `url`, nên `{{token}}` trong `logoutURL` được giữ nguyên cho Argo CD tự điền.

## Bước 7: Push và kiểm tra

Commit cả values, thư mục `argocd-sso/` (chỉ file `.sops.yaml` đã mã hóa và file mẫu) và `applications/argocd-sso.yaml`, rồi push. Argo CD sẽ:

1. Thấy Application mới `argocd-sso`, giải mã và tạo Secret `argocd-oidc-keycloak`.
2. Sync Application `argocd`, cập nhật ConfigMap `argocd-cm` và `argocd-rbac-cm`. `argocd-server` tự đọc lại cấu hình, không cần khởi động lại.

Kiểm tra:

```powershell
kubectl -n argocd get secret argocd-oidc-keycloak --show-labels
kubectl -n argocd get cm argocd-cm -o jsonpath="{.data.oidc\.config}"
```

- Dòng đầu phải thấy nhãn `app.kubernetes.io/part-of=argocd`. Thiếu nhãn này, Argo CD coi `$argocd-oidc-keycloak:clientSecret` là chuỗi thường và Keycloak trả lỗi `unauthorized_client`.

Mở `https://argocd.home.lab` trong cửa sổ ẩn danh, bấm **Log in via Keycloak**, đăng nhập. Góc trái dưới **User Info** sẽ hiện tên và nhóm `argocd-admins`. Thử bấm Sync một app: chạy được là phân quyền đã đúng.

### Khi không vào được

| Hiện tượng | Nguyên nhân thường gặp |
|---|---|
| Keycloak báo `Invalid parameter: redirect_uri` | `url` trong values và Valid redirect URIs trong Keycloak không khớp từng ký tự |
| Quay về Argo CD với lỗi `failed to get token` / `unauthorized_client` | Sai client secret, hoặc Secret thiếu nhãn `part-of` |
| Lỗi `issuer did not match` | Pod và trình duyệt thấy Keycloak ở hai tên khác nhau |
| Đăng nhập được nhưng không thấy app nào | Token không có `groups`: kiểm tra mapper, **Full group path** đang Off, scope đã gắn vào client |
| Đăng nhập lặp vòng hoặc lỗi 401 | Khởi động lại server: `kubectl -n argocd rollout restart deploy argocd-server` |

Xem token thực tế: trong Keycloak, **Clients → argocd → Client scopes → Evaluate**, chọn user, xem **Generated ID token**. Phải có `"groups": ["argocd-admins"]`.

Log phía Argo CD: `kubectl -n argocd logs deploy/argocd-server | Select-String -Pattern oidc`.

## Đi tiếp từ đây

- **Đăng nhập CLI bằng SSO**: lệnh `argocd login argocd.home.lab --sso --grpc-web` mở trình duyệt và nhận code ở `http://localhost:8085/auth/callback`. Cách gọn là bật **PKCE** (`enablePKCEAuthentication: true`), thêm redirect URI cho CLI và `/pkce/verify` vào client. Trước mắt CLI vẫn dùng tài khoản `admin`.
- **Bỏ mật khẩu admin khỏi việc hằng ngày**: khi SSO chạy ổn, đổi mật khẩu `admin` thành một chuỗi dài, cất ngoài máy, chỉ dùng khi Keycloak hỏng. Xóa Secret `argocd-initial-admin-secret`.
- **Keycloak bằng code**: realm, client `argocd`, scope `groups`, nhóm `argocd-admins` có thể khai báo trong `ops/tofu/keycloak`. Client secret sinh ra ở đó rồi đưa vào SOPS, không còn bước copy tay.
- **Một tài khoản cho mọi thứ**: Proxmox, Immich, Grafana sau này đều nói OIDC, mỗi ứng dụng một client, dùng chung realm `homelab` và cùng kiểu phân quyền theo nhóm.
