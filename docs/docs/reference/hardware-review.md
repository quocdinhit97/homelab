---
sidebar_position: 6
title: Đánh giá phần cứng
---

# Nhìn lại phần cứng: cái gì đủ, cái gì nên nâng cấp

Sau một thời gian chạy Proxmox, K3s và các service, đây là lúc nhìn lại từng thiết bị: nó đang gánh việc gì, giới hạn nằm ở đâu, và nâng cấp cái nào thì đáng tiền nhất.

## Router: MikroTik hEX RB750Gr3

hEX chạy PPPoE, 4 mạng, DHCP, DNS rất nhẹ nhàng. Giới hạn của nó nằm ở **CPU**: traffic đi giữa các mạng (ví dụ Dell ở WORK gọi master K3s ở HOMELAB) phải đi qua CPU của router. Khi bật đủ bộ firewall tách mạng, mỗi gói tin phải qua thêm nhiều rule, tốc độ giữa các mạng sẽ giảm.

Hiện tại vẫn đủ. Cách kiểm tra: sau khi bật firewall, mở **Tools > Profile** trong WinBox lúc đang copy file lớn giữa hai mạng. Nếu CPU thường xuyên chạm 100% thì mới tính tới router mạnh hơn.

## Access point: ZTE E1600 và Aruba IAP-325

Cả hai đều ổn. Aruba có đủ thứ cần cho mạng Work và IoT: nhiều SSID gắn VLAN, cách ly client. Không cần thay.

## ThinkCentre M710q

| Thành phần | Nhận xét |
|---|---|
| **RAM 32 GB** | Thoải mái cho các LXC và 1 đến 2 VM K3s |
| **CPU 4 nhân** | Đủ dùng, sẽ hơi chật nếu chạy nhiều VM K3s cùng lúc |
| **NVMe 256 GB** | **Nút thắt lớn nhất.** Proxmox, disk của mọi VM/LXC, image container, bản snapshot đều nằm ở đây |
| **SSD 128 GB** | Nhỏ, chỉ hợp làm chỗ chứa phụ |

RAM và CPU có thể chờ, nhưng dung lượng ổ sẽ hết sớm nhất. Thay NVMe 1 TB là nâng cấp đáng giá nhất cho máy này.

## Dell 5559

Đủ sức làm K3s worker và chạy Immich trên Docker. Điểm yếu duy nhất là **Wi-Fi**: worker rớt mạng thì Pod trên nó cũng mất kết nối. MikroTik còn trống cổng `ether5`, một sợi dây LAN là xong.

## Những thứ còn thiếu

- **UPS.** Mất điện đúng lúc PostgreSQL hoặc VM đang ghi disk có thể làm hỏng dữ liệu. UPS cho thời gian để tắt máy đúng cách, và NUT giúp việc tắt máy diễn ra tự động.
- **Nơi lưu backup riêng.** Ảnh Immich chỉ có một bản. Một NAS hoặc ổ ngoài là điều kiện để làm [backup 3-2-1](../journey/backup-resilience.md).

## Nâng cấp theo thứ tự nào

Ưu tiên thứ bảo vệ dữ liệu trước, rồi mới tới thứ tăng sức mạnh:

1. **Ổ backup** (NAS hoặc ổ ngoài): ảnh là thứ duy nhất không thể tạo lại.
2. **NVMe 1 TB** cho ThinkCentre.
3. **UPS** kèm NUT.
4. **Dây LAN cho Dell** vào `ether5`.
5. **Router mạnh hơn**: chỉ khi số liệu cho thấy hEX quá tải.

:::caution TODO
Model cụ thể và giá cho NVMe, UPS, NAS hoặc ổ ngoài.
:::
