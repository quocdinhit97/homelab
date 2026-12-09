---
sidebar_position: 12
title: 12. Hạ tầng dưới dạng code
---

# 12. Hạ tầng dưới dạng code: không bấm tay trên Proxmox nữa

Mở giao diện Proxmox, bấm **Create CT**, chọn template, điền CPU, RAM, IP... Làm vài lần thì nhanh. Nhưng thử nghĩ tới lúc ổ NVMe hỏng và phải dựng lại tất cả: LXC nào bao nhiêu RAM, IP gì, có bật Start at boot không? Những thứ đó chỉ nằm trong đầu, hoặc trong ảnh chụp màn hình.

**Infrastructure as Code** (IaC) giải quyết đúng chỗ này: mô tả hạ tầng bằng file text, để công cụ biến nó thành máy thật. File nằm trong Git, nên có lịch sử, có review, và dựng lại chỉ là chạy lại một lệnh.

## Ba lớp, mỗi lớp một công cụ

Một service như Caddy đi qua ba bước để chạy được. Mỗi bước hợp với một loại công cụ khác nhau:

| Lớp | Câu hỏi | Công cụ | Thư mục |
|---|---|---|---|
| Hạ tầng | Có máy chưa? CPU, RAM, disk, IP? | OpenTofu | `ops/tofu/` |
| Cấu hình máy | Trong máy cài gì, cấu hình ra sao? | Ansible | `ops/ansible/` |
| Ứng dụng trong cluster | Trong K3s chạy gì? | Argo CD | `ops/kubernetes/` |

Giữ đúng ranh giới giữa các lớp giúp mọi thứ dễ hiểu: muốn biết LXC Caddy có bao nhiêu RAM thì xem `tofu/`, muốn biết Caddyfile thì xem `ansible/`.

## OpenTofu hoạt động thế nào

**OpenTofu** là bản mã nguồn mở của Terraform. Bạn viết trạng thái mong muốn:

```hcl title="ops/tofu/proxmox/caddy.tf (ví dụ)"
resource "proxmox_virtual_environment_container" "caddy" {
  node_name = "pve"
  started   = true
  start_on_boot = true

  cpu    { cores = 1 }
  memory { dedicated = 512 }

  initialization {
    hostname = "caddy"
    ip_config {
      ipv4 {
        address = "10.10.50.20/24"
        gateway = "10.10.50.1"
      }
    }
  }
  # template, disk, network...
}
```

Rồi chạy hai lệnh:

| Lệnh | Làm gì |
|---|---|
| `tofu plan` | So file với thực tế, in ra sẽ **tạo, sửa, xóa** những gì. Chưa đụng vào gì cả |
| `tofu apply` | Thực hiện đúng những gì `plan` vừa in |

Để biết "thực tế" đang thế nào, OpenTofu lưu một file **state** ghi lại từng thứ nó đã tạo. File này chứa cả thông tin nhạy cảm nên **không commit**, phải cất ở nơi riêng.

Provider cho Proxmox là `bpg/proxmox`, nói chuyện với Proxmox qua API ở `https://10.10.50.10:8006`. Cùng cách đó, provider `routeros` quản lý MikroTik (DHCP lease, DNS, firewall) và provider `cloudflare` quản lý tunnel, DNS, Access.

## Từ chạy tay tới tự động

Cách học tốt nhất là đi từng nấc:

1. **Chạy tay từ máy cá nhân.** Viết code cho một LXC, chạy `tofu plan`, đọc kỹ, rồi `tofu apply`. Với các LXC đang chạy sẵn, dùng `tofu import` để đưa chúng vào state thay vì tạo lại.
2. **Để GitHub Actions chạy.** Khi đã quen, mỗi pull request tự chạy `tofu plan` và đăng kết quả vào PR. Merge vào `main` thì tự `tofu apply`.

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

Vì sao cần **self-hosted runner**? Máy chạy job của GitHub nằm trên Internet, không vào được `10.10.50.10` trong mạng nhà (và không nên mở Proxmox ra Internet chỉ vì việc này). Một runner nhỏ chạy trong HOMELAB sẽ chủ động kết nối ra GitHub để nhận job, giống cách cloudflared mở kết nối ra Cloudflare.

## Ansible tiếp nối ở đâu

OpenTofu tạo xong một LXC trống. Ansible SSH vào và làm phần còn lại: cài gói, đặt file cấu hình, bật service. Playbook viết sao cho chạy nhiều lần vẫn ra cùng một kết quả, nên muốn sửa cấu hình chỉ cần sửa playbook và chạy lại. Cài K3s cho master và worker cũng là việc của Ansible.

:::caution TODO
- Tạo API token riêng cho OpenTofu trên Proxmox, quyền tối thiểu. Lưu trong GitHub secrets hoặc mã hóa bằng SOPS.
- Chọn nơi lưu state.
- Viết code cho LXC đầu tiên (Caddy) và import các LXC, VM đang có.
- Inventory và playbook Ansible đầu tiên.
:::
