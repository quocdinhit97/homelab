---
sidebar_position: 14
title: 14. Caddy theo GitOps
---

# 14. Caddy theo GitOps: sửa cấu hình bằng pull request

Mỗi lần thêm một tên miền, mình lại SSH vào LXC Caddy, mở `nano /etc/caddy/Caddyfile`, sửa, reload. Nhanh, nhưng có vài thứ không ổn: không ai biết file đã đổi gì so với tuần trước, gõ sai một dấu ngoặc là Caddy không reload được, và nếu LXC hỏng thì Caddyfile mất theo.

Trong cluster K3s, Argo CD đã giải quyết đúng những vấn đề này: mọi thứ nằm trong Git, thay đổi đi qua commit. Chương này mang cách làm đó ra ngoài cluster, cho Caddy.

## Ý tưởng

```mermaid
flowchart LR
  PR@{ device: "git", label: "<b>Pull request</b><br/>sửa Caddyfile" }
  CHECK@{ device: "systemd", label: "<b>Runner</b><br/>caddy validate<br/>ansible --check --diff" }
  MERGE@{ device: "git", label: "<b>Merge main</b>" }
  subgraph LAB["HOMELAB"]
    RUN@{ device: "systemd", label: "<b>Runner</b><br/>LXC · 10.10.50.60" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>10.10.50.20" }
  end
  PR e1@--> CHECK
  CHECK e2@--> MERGE
  MERGE e3@--> RUN
  RUN e4@-->|SSH · ansible-playbook| CADDY
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class e1,e2,e3 eWan
  class e4 eLab
  class LAB zLab
```

1. Caddyfile nằm trong repo: `ops/ansible/roles/caddy/files/Caddyfile`.
2. Mở PR: GitHub Actions kiểm tra cú pháp và cho xem trước file trên máy sẽ đổi những dòng nào.
3. Merge vào `main`: Actions chạy Ansible, đẩy file lên LXC Caddy và reload.

## Ansible làm gì ở đây

Playbook `ops/ansible/playbooks/caddy.yml` gọi role `caddy`, gồm hai việc:

```yaml title="ops/ansible/roles/caddy/tasks/main.yml (rút gọn)"
- name: Cập nhật Caddyfile
  ansible.builtin.copy:
    src: Caddyfile
    dest: /etc/caddy/Caddyfile
    backup: true
    validate: caddy validate --adapter caddyfile --config %s
  notify: Reload caddy
```

Ba chi tiết làm nên sự an toàn:

- **Idempotent.** Ansible so file trong repo với file trên máy. Giống nhau thì không làm gì. Chạy bao nhiêu lần cũng ra cùng một kết quả.
- **`validate` trước khi thay.** File mới được copy ra một chỗ tạm, `caddy validate` kiểm tra nó **ngay trên máy Caddy**. Lỗi thì dừng, file cũ vẫn nguyên, Caddy vẫn chạy bình thường.
- **Handler chỉ chạy khi có thay đổi.** `notify: Reload caddy` chỉ kích hoạt khi file thực sự đổi. Reload của Caddy không làm rớt kết nối đang mở.

`backup: true` giữ lại bản cũ ngay cạnh file mới (có kèm thời gian trong tên), phòng khi cần so sánh.

## Đẩy hay kéo?

Có hai cách để thay đổi trong Git tới được máy Caddy:

| | **Đẩy** (GitHub Actions + runner) | **Kéo** (`ansible-pull` chạy định kỳ trên máy Caddy) |
|---|---|---|
| Cách chạy | Merge xong thì runner SSH vào máy và chạy playbook | Máy Caddy tự `git pull` mỗi vài phút rồi tự chạy playbook |
| Kiểm tra trước khi merge | Có: validate và xem diff ngay trong PR | Không |
| Biết khi lỗi | Job đỏ trên GitHub, có email | Phải tự đọc log trên máy |
| Cần thêm gì | Một LXC runner | Không cần gì thêm |

Kiểu **kéo** giống cách Argo CD làm và đơn giản hơn. Nhưng ở đây cái lợi lớn nhất là được **kiểm tra ngay trong PR** trước khi đụng vào máy thật. Thêm nữa, runner này sẽ được dùng lại cho OpenTofu ở [chương 12](./infrastructure-as-code.md). Vì vậy mình chọn kiểu **đẩy**.

### Vì sao runner phải ở trong nhà

Runner của GitHub chạy trên Internet, không vào được `10.10.50.20`. Một **self-hosted runner** chạy trong HOMELAB thì ngược lại: nó chủ động mở kết nối ra GitHub để nhận việc, giống cloudflared. Không cần mở cổng nào từ Internet vào nhà.

:::danger Runner trong nhà và repo public
Repo `homelab` public để có GitHub Pages. Nếu ai đó fork repo và mở PR có sửa workflow, code của họ có thể chạy trên runner **trong mạng nhà bạn**. Hai lớp chặn:

1. Job kiểm tra PR chỉ chạy khi PR đến từ chính repo (`head.repo.full_name == github.repository`).
2. **Settings > Actions > General > Fork pull request workflows**: chọn **Require approval for all external contributors**.
:::

## Bước 1: Tạo LXC cho runner

Trên Proxmox, tạo LXC từ template **Ubuntu 24.04**: 1 vCPU, 1 GB RAM, 8 GB disk, IP `10.10.50.60/24`, gateway `10.10.50.1`, bật Start at boot.

Vào LXC (console Proxmox hoặc SSH), cài công cụ:

```bash
apt update && apt install -y ansible git curl debian-keyring debian-archive-keyring apt-transport-https gpg
# Caddy chỉ để chạy `caddy validate`, không chạy như service trên runner
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
apt update && apt install -y caddy
systemctl disable --now caddy

adduser --disabled-password --gecos "" runner
```

## Bước 2: Cho runner SSH vào Caddy bằng key

Ansible đăng nhập vào máy Caddy bằng SSH key. Key nằm **trên runner**, không nằm trong GitHub, không nằm trong repo.

```bash
su - runner
ssh-keygen -t ed25519 -N "" -C gha-runner
cat ~/.ssh/id_ed25519.pub        # copy dòng này
ssh-keyscan 10.10.50.20 >> ~/.ssh/known_hosts
```

Trên LXC **Caddy**, dán public key vào cuối `/root/.ssh/authorized_keys`:

```bash
mkdir -p /root/.ssh && chmod 700 /root/.ssh
echo "<PUBLIC_KEY_CỦA_RUNNER>" >> /root/.ssh/authorized_keys
chmod 600 /root/.ssh/authorized_keys
```

Quay lại runner (user `runner`), thử:

```bash
ssh root@10.10.50.20 caddy version
```

`ssh-keyscan` lưu "dấu vân tay" của máy Caddy. Nhờ vậy lần sau nếu có máy khác giả làm `10.10.50.20`, SSH sẽ từ chối kết nối.

## Bước 3: Đăng ký runner với GitHub

Trên GitHub: repo `homelab` > **Settings > Actions > Runners > New self-hosted runner**, chọn **Linux, x64**. GitHub hiện sẵn các lệnh tải và cấu hình kèm một token dùng một lần. Chạy chúng trong LXC với user `runner`, chỉ thêm nhãn và tên ở bước `config.sh`:

```bash
./config.sh --url https://github.com/quocdinhit97/homelab --token <TOKEN_TỪ_GITHUB> \
  --name gha-runner --labels homelab --unattended
```

Cài runner thành service để tự chạy khi LXC khởi động (chạy bằng root, service vẫn chạy dưới user `runner`):

```bash
exit                      # về root
cd /home/runner/actions-runner
./svc.sh install runner
./svc.sh start
```

Trên GitHub, runner `gha-runner` phải hiện **Idle**. Workflow chọn đúng runner này nhờ `runs-on: [self-hosted, homelab]`.

Cuối cùng, bật lớp chặn thứ hai: **Settings > Actions > General > Fork pull request workflows > Require approval for all external contributors**.

## Bước 4: Lần chạy đầu tiên

Caddyfile trên máy đang là bản sửa tay, có thể khác bản trong repo vài dấu cách hay thứ tự. Xem trước khác biệt, chưa đổi gì:

```bash
# Trên runner, user runner
git clone https://github.com/quocdinhit97/homelab.git && cd homelab/ops/ansible
ansible-playbook playbooks/caddy.yml --check --diff
```

Nếu chỉ khác về định dạng hoặc đúng là những gì bạn muốn, merge một PR bất kỳ có chạm vào `ops/ansible/roles/caddy/` (hoặc bấm **Run workflow** cho workflow **Caddy** trên tab Actions) để triển khai lần đầu.

## Từ giờ, thêm một tên miền thế nào

1. Tạo nhánh, sửa `ops/ansible/roles/caddy/files/Caddyfile`.
2. Mở PR. Job **Kiểm tra (PR)** chạy `caddy validate` và in ra diff sẽ áp lên máy.
3. Xanh thì merge. Job **Triển khai (main)** đẩy file và reload Caddy.

Với ứng dụng trong K3s thì còn đơn giản hơn: khối `*.apps.home.lab` đã có sẵn, chỉ cần thêm Ingress trong `ops/kubernetes/`, không đụng tới Caddy.

:::caution TODO
- Tạo LXC runner, sau này chuyển sang khai báo bằng OpenTofu.
- Đưa cả việc cài Caddy (gói, service) vào role, để dựng lại LXC Caddy từ đầu chỉ bằng một lệnh.
:::
