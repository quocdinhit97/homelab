---
sidebar_position: 9
title: 9. Backup & độ ổn định
---

import {Products} from '@site/src/components/ProductCard';

# 9. Backup & độ ổn định

Homelab chạy được rồi, nhưng thử hỏi một câu khó chịu: nếu sáng mai ổ SSD chứa ảnh không lên nữa thì sao? Toàn bộ ảnh các chuyến đi nằm trên **đúng một ổ**, cắm qua USB. Không có bản thứ hai nào cả. Chương này đi tìm cách để câu hỏi đó không còn đáng sợ.

## Bắt đầu từ thứ không thể tạo lại

Không phải dữ liệu nào cũng quan trọng như nhau. LXC Caddy hỏng thì dựng lại trong 10 phút. Image Docker mất thì tải lại. Nhưng **ảnh gốc** mất là mất vĩnh viễn. Vì vậy backup bắt đầu từ Immich.

Immich có hai phần, thiếu một phần là không khôi phục được trọn vẹn:

| Phần | Nằm ở | Vì sao cần |
|---|---|---|
| Ảnh, video gốc | `/mnt/photos/immich/library` (SSD qua USB) | Dữ liệu thật, không thể tạo lại |
| Database | Container PostgreSQL của Immich, trên ổ trong máy | Album, người trong ảnh, metadata. Mất database thì còn ảnh nhưng mất hết cách sắp xếp |

Database không nên copy thẳng thư mục dữ liệu khi đang chạy, vì file có thể đang ghi dở. Cách đúng là **dump** ra file trước (`pg_dumpall`, hoặc dùng bản dump tự động mà Immich lưu trong `UPLOAD_LOCATION/backups`), rồi backup file dump đó.

## Nguyên tắc 3-2-1

Một quy tắc cũ nhưng rất đúng:

- **3** bản dữ liệu: bản gốc và 2 bản sao.
- **2** loại thiết bị khác nhau: một ổ hỏng không kéo theo bản kia.
- **1** bản ở ngoài nhà: cháy, trộm, sét đánh cũng không mất hết.

```mermaid
flowchart LR
  subgraph DELL["Dell 5559"]
    IMM@{ device: "immich", label: "<b>Immich</b><br/>ảnh + DB dump" }
    R@{ device: "backup", label: "<b>Restic / Kopia</b><br/>chạy theo lịch" }
  end
  NAS@{ device: "nas", label: "<b>NAS / ổ ngoài</b><br/>trong nhà" }
  B2@{ device: "cloudflare", label: "<b>Cloud</b><br/>vd. Backblaze B2" }
  IMM e1@--> R
  R e2@-->|bản 2| NAS
  R e3@-->|bản 3, mã hóa| B2
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  class e1 eMain
  class e2,e3 eBackup
  class DELL zMain
```

## Chọn công cụ: Restic hay Kopia

Copy bằng `rsync` thì đơn giản, nhưng chỉ giữ được bản mới nhất: lỡ xóa nhầm một album, lần chạy sau cũng xóa luôn ở bản sao. Công cụ backup thật sự giải quyết việc đó bằng **snapshot**:

- **Snapshot theo thời gian**: mỗi lần chạy tạo một mốc, muốn lấy lại ảnh của tuần trước thì mở mốc tuần trước.
- **Khử trùng lặp**: dữ liệu được chia thành từng khối, khối nào đã có thì không lưu lại. Ảnh cũ không bị gửi lại mỗi lần, chỉ ảnh mới tốn thời gian.
- **Mã hóa trước khi gửi đi**: bản trên cloud chỉ là dữ liệu mã hóa, nhà cung cấp không xem được ảnh.

| | Restic | Kopia |
|---|---|---|
| Cách dùng | Dòng lệnh, gọn, dễ viết script | Dòng lệnh và có giao diện web |
| Đích lưu | Ổ local, SFTP, S3, Backblaze B2... | Tương tự |
| Hợp với | Người thích systemd timer và script | Người muốn xem, khôi phục bằng giao diện |

Cả hai đều tốt. Nếu thích tự động hóa bằng script như price-checker ở [chương 3](./old-laptop.mdx), Restic là lựa chọn tự nhiên.

## Những bước sẽ làm

1. Có chỗ chứa trong nhà: NAS hoặc một ổ ngoài.
2. Tạo bucket trên cloud (ví dụ Backblaze B2), giá rẻ cho dữ liệu ít đọc.
3. Script backup: dump database Immich, rồi Restic/Kopia snapshot cả thư mục ảnh lẫn file dump, gửi tới cả hai đích.
4. Chạy bằng **systemd timer** mỗi đêm, giữ snapshot theo kiểu 7 ngày, 4 tuần, 12 tháng.
5. **Thử khôi phục** một album ra thư mục khác. Backup chưa từng được restore thử thì chưa thể tin.

:::caution TODO
Chọn công cụ, mua ổ hoặc NAS, viết script và lịch chạy, ghi lại lần test restore đầu tiên.
:::

## Còn Immich và K3s?

Ảnh nằm trên ổ cắm vào Dell, nên Immich vẫn chạy trên Docker. Chuyển vào K3s chỉ có ý nghĩa khi có storage dùng chung, lý do nằm ở [chương 10](./k3s-roadmap.md#có-nên-đưa-immich-vào-k3s).

## Hai lớp backup cho PostgreSQL

```mermaid
flowchart LR
  subgraph LAB["HOMELAB"]
    PG@{ device: "postgresql:64", label: "<b>PostgreSQL</b> LXC" }
    PVE@{ device: "proxmox", label: "<b>Proxmox</b><br/>vzdump" }
  end
  subgraph STORE["Backup storage"]
    NAS@{ device: "nas:64", label: "<b>NAS</b>" }
  end
  PG e1@-->|pg_dump| NAS
  PG e2@-->|snapshot| PVE
  PVE e3@-->|LXC backup| NAS
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  class e1 eDb
  class e2,e3 eBackup
  class LAB zLab
  class STORE zBackup
```

:::caution TODO
Lịch backup, retention, script `pg_dump`, cấu hình backup job trong Proxmox, và **test restore**.
:::

## Tự phục hồi sau mất điện

```mermaid
flowchart LR
  P@{ device: "ups", label: "<b>Có điện lại</b>" }
  B@{ device: "thinkcentre", label: "<b>BIOS</b><br/>auto power-on" }
  V@{ device: "proxmox", label: "<b>Proxmox</b> boot" }
  S@{ device: "autostart", label: "<b>Start at boot</b><br/>theo thứ tự" }
  D@{ device: "systemd", label: "<b>systemd</b><br/>services" }
  P e1@--> B
  B e2@--> V
  V e3@--> S
  S e4@--> D
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  class e1,e2,e3,e4 eLab
```

## Nâng cấp tiếp theo: UPS

Mất điện đột ngột khi database hoặc VM đang ghi disk có thể làm hỏng dữ liệu. UPS là nâng cấp quan trọng nhất ở giai đoạn này.

:::caution TODO
Model UPS (link Shopee), NUT để shutdown an toàn.
:::

## Thiết bị trong chương này

<Products ids={['ups']} hideChapterLink />
