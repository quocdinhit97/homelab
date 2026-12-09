---
sidebar_position: 1
title: 1. Điểm xuất phát
---

# 1. Điểm xuất phát

Trước khi có MikroTik, VLAN hay Proxmox, mạng nhà mình cũng giống hầu hết các gia đình khác: một con router của nhà mạng lo tất cả.

## Bối cảnh: một router cho tất cả

Mọi thiết bị trong nhà đều kết nối vào **cùng một mạng Wi-Fi** phát ra từ router VNPT. Laptop làm việc, điện thoại, TV của người nhà, camera, công tắc thông minh đều nằm chung một chỗ.

```mermaid
flowchart TB
  NET@{ device: "internet", label: "<b>Internet</b>" }

  subgraph FLAT["Một mạng Wi-Fi chung cho cả nhà"]
    VNPT@{ device: "vnpt:72", label: "<b>Router VNPT</b><br/>NAT · DHCP · Wi-Fi" }
    LAP@{ device: "laptop", label: "<b>Laptop</b><br/>làm việc" }
    OLD@{ device: "laptop", label: "<b>Laptop cũ</b>" }
    PHONE@{ device: "phone", label: "<b>Điện thoại</b><br/>gia đình" }
    TV@{ device: "tv", label: "<b>TV</b>" }
    CAM@{ device: "camera", label: "<b>Camera</b>" }
    SW@{ device: "lightswitch", label: "<b>Công tắc Wi-Fi</b>" }
  end

  NET e1@<--> VNPT
  VNPT e2@-.- LAP
  VNPT e3@-.- OLD
  VNPT e4@-.- PHONE
  VNPT e5@-.- TV
  VNPT e6@-.- CAM
  VNPT e7@-.- SW

  e1@{ animate: true }
  class e1 eWan
  class e2,e3 eMain
  class e4,e5 eFamily
  class e6,e7 eIot
  class FLAT zWan
```

Cách này đơn giản và đủ dùng trong thời gian đầu. Nhưng khi số thiết bị trong nhà tăng lên, các vấn đề bắt đầu xuất hiện.

## Vấn đề 1: rớt mạng giờ cao điểm

Buổi tối là lúc cả nhà cùng dùng mạng nhiều nhất. Đúng khung giờ đó, mạng hay **rớt giữa chừng**, đang dùng thì mất kết nối.

Mình đã thử **nâng cấp gói cước** lên băng thông cao hơn, nhưng tình trạng vẫn không cải thiện. Lúc này mới nhận ra vấn đề không nằm ở đường truyền mà nằm ở chính con router: một thiết bị phổ thông vừa phải định tuyến, vừa phát Wi-Fi, vừa cấp IP cho mọi thiết bị trong nhà, và nó **không chịu nổi** khi tải tăng cao.

## Vấn đề 2: mọi thiết bị chung một mạng

Không chỉ quá tải, việc để tất cả thiết bị trong cùng một mạng còn tạo ra **rủi ro bảo mật**:

- Camera và công tắc thông minh thường dùng firmware cũ, ít được cập nhật. Nếu một thiết bị bị chiếm quyền, kẻ tấn công có thể "nhìn thấy" và tiếp cận laptop làm việc ngay trong cùng mạng.
- Không có cách nào giới hạn thiết bị nào được nói chuyện với thiết bị nào.
- Router nhà mạng có rất ít tùy chọn cấu hình, gần như không thể tự kiểm soát.

```mermaid
flowchart LR
  CAM@{ device: "camera", label: "<b>Camera</b><br/>firmware cũ" }
  TV@{ device: "tv", label: "<b>TV</b>" }
  LAP@{ device: "laptop", label: "<b>Laptop</b><br/>làm việc" }
  CAM e1@-.->|truy cập được| LAP
  TV e2@-.->|truy cập được| LAP
  e1@{ animate: true }
  e2@{ animate: true }
  class e1,e2 eDeny
```

## Điều mình muốn

Từ hai vấn đề trên, mình đặt ra mục tiêu cho mạng nhà:

1. **Tách biệt** môi trường làm việc, thiết bị IoT và thiết bị gia đình ra các mạng riêng.
2. Mỗi mạng **không nhìn thấy nhau** nếu không được cho phép.
3. Mạng **chịu được tải lớn** vào giờ cao điểm, không còn cảnh rớt giữa chừng.

```mermaid
flowchart TB
  NET@{ device: "internet", label: "<b>Internet</b>" }
  Q(["❓ Giải pháp nào?"])
  subgraph WORK["Làm việc"]
    LAP@{ device: "laptop", label: "<b>Laptop</b>" }
  end
  subgraph FAM["Gia đình"]
    PHONE@{ device: "phone", label: "<b>Điện thoại</b>" }
    TV@{ device: "tv", label: "<b>TV</b>" }
  end
  subgraph IOT["IoT"]
    CAM@{ device: "camera", label: "<b>Camera</b>" }
    SW@{ device: "lightswitch", label: "<b>Công tắc</b>" }
  end
  NET e1@<--> Q
  Q e2@--- WORK
  Q e3@--- FAM
  Q e4@--- IOT
  e1@{ animate: true }
  class e1 eWan
  class e2 eMain
  class e3 eFamily
  class e4 eIot
  class Q nWan
  class WORK zMain
  class FAM zFamily
  class IOT zIot
```

## Bước tiếp theo

Từ những khó khăn và suy nghĩ đó, mình bắt đầu tìm hiểu trên Internet về các giải pháp: nên dùng thiết bị gì, chia mạng như thế nào, và cấu hình ra sao cho phù hợp với một gia đình. Kết quả của quá trình tìm hiểu đó nằm ở chương tiếp theo: [2. Tách mạng với MikroTik](./network-segmentation.mdx).
