# tofu/cloudflare

Cloudflare cho phần **ngoài K3s**: cấu hình tunnel cũ (connector LXC `10.10.50.111`), DNS của `pve`, `auth`, Immich, và Cloudflare Access (Keycloak + OTP). Hướng dẫn đầy đủ: chương 16 trong `docs/`.

App trong K3s **không** khai báo ở đây: DNS do external-dns tạo, tunnel `homelab-k3s` cấu hình ở `ops/kubernetes/platform/cloudflared`.

| File | Nội dung |
|---|---|
| `versions.tf` | Provider `cloudflare/cloudflare` v5, backend `pg` (LXC `.25`), mã hóa state |
| `variables.tf` | Biến bí mật, nạp từ `secrets.sops.yaml` |
| `locals.tf` | Account ID, Tunnel ID, danh sách dịch vụ public |
| `zones.tf` | Tra zone ID theo tên domain |
| `tunnel.tf` | Ingress của tunnel cũ |
| `dns.tf` | CNAME cho từng dịch vụ public |
| `access.tf` | IdP (OTP, Keycloak), policy, app Proxmox và Keycloak admin |
| `imports.tf` | Import tài nguyên có sẵn, xóa sau lần apply đầu |

## Chạy

```powershell
# ở gốc repo
. ops/tofu/load-secrets.ps1 ops/tofu/cloudflare
tofu -chdir=ops/tofu/cloudflare init
tofu -chdir=ops/tofu/cloudflare plan
tofu -chdir=ops/tofu/cloudflare apply
```

## Tìm ID để import

```powershell
. ops/tofu/load-secrets.ps1 ops/tofu/cloudflare
$h = @{ Authorization = "Bearer $env:CLOUDFLARE_API_TOKEN" }
$api = "https://api.cloudflare.com/client/v4"

# Zone ID
(Invoke-RestMethod "$api/zones?name=quocdinh.dev" -Headers $h).result | Select-Object id, name

# Record ID của từng hostname
(Invoke-RestMethod "$api/zones/<ZONE_ID>/dns_records?per_page=100" -Headers $h).result |
  Select-Object id, name, type, content | Format-Table

# Tunnel (lấy ID tunnel cũ)
(Invoke-RestMethod "$api/accounts/<ACCOUNT_ID>/cfd_tunnel?is_deleted=false" -Headers $h).result |
  Select-Object id, name, status

# Cấu hình hiện tại của tunnel cũ (hostname nào đang đi đâu)
(Invoke-RestMethod "$api/accounts/<ACCOUNT_ID>/cfd_tunnel/<OLD_TUNNEL_ID>/configurations" -Headers $h).result.config.ingress

# IdP và Access app có sẵn
(Invoke-RestMethod "$api/accounts/<ACCOUNT_ID>/access/identity_providers" -Headers $h).result | Select-Object id, name, type
(Invoke-RestMethod "$api/accounts/<ACCOUNT_ID>/access/apps" -Headers $h).result | Select-Object id, name, domain
```

## Secret

`secrets.sops.yaml` (mã hóa SOPS) chứa token Cloudflare, chuỗi kết nối PostgreSQL, passphrase state, client secret Keycloak, email được phép. Mẫu ở `secrets.example.yaml`. Passphrase state cất thêm một bản trong trình quản lý mật khẩu: mất nó là không đọc lại được state.
