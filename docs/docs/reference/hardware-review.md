---
sidebar_position: 6
title: Đánh giá phần cứng
---

# Đánh giá phần cứng và nâng cấp

Đánh giá tháng 12/2026, dựa trên những gì homelab đang chạy và kế hoạch sắp tới (K3s, Argo CD, backup).

## Thiết bị mạng

| Thiết bị | Đánh giá | Cần làm |
|---|---|---|
| **MikroTik hEX RB750Gr3** | Đủ dùng cho hiện tại: PPPoE, 4 mạng, DNS. CPU yếu, khi bật đủ firewall tách mạng và VLAN thì tốc độ định tuyến giữa các mạng sẽ giảm, nhất là với đường truyền lớn. | Giữ. Theo dõi CPU sau khi bật firewall. Chỉ nâng cấp nếu CPU thường xuyên quá tải. |
| **ZTE E1600** | Ổn cho mạng gia đình. | Giữ. |
| **Aruba IAP-325** | Ổn: nhiều SSID, VLAN, cách ly client. | Giữ. |
| **Cổng `ether5`** | Đang trống. | Cắm dây cho Dell để bỏ phụ thuộc Wi-Fi. |

## ThinkCentre M710q

| Thành phần | Đánh giá |
|---|---|
| **RAM 32 GB** | Đủ cho các LXC hiện tại và 1 đến 2 VM K3s. |
| **CPU 4 nhân** | Hơi chật khi thêm nhiều VM K3s, nhưng đủ cho giai đoạn này. |
| **NVMe 256 GB** | **Điểm nghẽn chính.** Proxmox, disk các VM/LXC, image container đều nằm đây, sẽ đầy nhanh. |
| **SSD 128 GB** | Nhỏ, dùng tạm cho dữ liệu phụ. |

## Dell Inspiron 5559

Đủ làm K3s worker và chạy Docker cho Immich. Điểm yếu là Wi-Fi: nên cắm dây vào `ether5` của MikroTik và đặt static lease.

## Còn thiếu

- **UPS**: mất điện đột ngột có thể làm hỏng dữ liệu của PostgreSQL và VM. Xem [chương 9](../journey/backup-resilience.md).
- **Nơi lưu backup riêng**: NAS hoặc ổ ngoài. Hiện chưa có chỗ nào để chứa bản sao của ảnh Immich.

## Thứ tự nâng cấp đề xuất

1. **Ổ backup** (NAS hoặc ổ ngoài): bảo vệ ảnh Immich, dữ liệu không thể tạo lại.
2. **NVMe 1 TB** cho ThinkCentre: thay ổ 256 GB.
3. **UPS** kèm NUT để tắt máy an toàn.
4. **Dây LAN cho Dell** vào `ether5`.
5. MikroTik mạnh hơn: chỉ khi cần.

:::caution TODO
Model cụ thể và giá cho NVMe, UPS, NAS/ổ ngoài.
:::
