---
sidebar_position: 1
title: Overview
slug: /intro
---

# Homelab overview

This page gives you the big picture of what I currently run: which devices, how they connect and what each machine is doing. The chapters in the [Journey](/docs/journey/starting-point) section tell the story of how I got here, step by step.

:::note Status
The homelab is still a work in progress. Items marked **🚧** are not deployed yet, and **TODO** marks details I will fill in later.
:::

## 1. Hardware and connections

```mermaid
flowchart TB
  NET@{ device: "internet", label: "<b>Internet</b>" }
  VNPT@{ device: "vnpt", label: "<b>Modem VNPT</b><br/>Bridge mode" }
  MT@{ device: "mikrotik:72", label: "<b>MikroTik hEX</b><br/>RB750Gr3" }
  ARUBA@{ device: "ap-aruba", label: "<b>Aruba 325</b><br/>AP · 2 SSID" }

  subgraph FAM["FAMILY · 192.168.4.0/24"]
    ZTE@{ device: "ap-zte", label: "<b>ZTE E1600</b><br/>Wi-Fi 6" }
    PHONE@{ device: "phone", label: "<b>Phone</b>" }
    TV@{ device: "tv", label: "<b>TV</b>" }
  end

  subgraph WORK["WORK · 10.10.12.0/24"]
    LAP@{ device: "laptop", label: "<b>Old laptop</b><br/>Ubuntu" }
  end

  subgraph IOT["IoT · 192.168.10.0/24"]
    CAM@{ device: "camera", label: "<b>Camera</b>" }
    SW@{ device: "lightswitch", label: "<b>Wi-Fi switch</b>" }
  end

  subgraph LAB["HOMELAB · 10.10.50.0/24"]
    M710@{ device: "thinkcentre:72", label: "<b>ThinkCentre M710q</b><br/>Proxmox" }
  end

  NET e1@<--> VNPT
  VNPT e2@<-->|PPPoE| MT
  MT e3@---|ether2| ZTE
  MT e4@---|ether3 · VLAN trunk| ARUBA
  MT e5@---|ether4| M710
  ZTE -.- PHONE
  ZTE -.- TV
  ARUBA e6@-.-|SSID Work| LAP
  ARUBA e7@-.-|SSID IoT| CAM
  ARUBA e8@-.- SW

  e1@{ animate: true }
  e2@{ animate: true }
  class e1,e2 eWan
  class e3 eFamily
  class e4 eWan
  class e5 eLab
  class e6 eMain
  class e7,e8 eIot
  class FAM zFamily
  class WORK zMain
  class IOT zIot
  class LAB zLab
```

The **MikroTik** is the brain of the network. The VNPT modem only converts the fiber signal to Ethernet; everything else is handled by the MikroTik and split across its ports.

| Device | Role | Connection |
|---|---|---|
| **VNPT modem** | Switched to bridge mode, acts as an ONT only | Fiber in, Ethernet out to the MikroTik |
| **MikroTik hEX RB750Gr3** | Main router: PPPoE, DHCP, VLANs, firewall, internal DNS | `ether1` gets Internet from the modem |
| **ZTE E1600** | Wi-Fi 6 access point for the family | `ether2` |
| **Aruba 325** | Access point broadcasting 2 SSIDs: Work and IoT | `ether3`, Work untagged + IoT VLAN 10 |
| **ThinkCentre M710q** | Main homelab machine running Proxmox | `ether4`, wired |
| **Dell Inspiron 5559** | First homelab laptop, now a K3s worker | Work Wi-Fi via the Aruba, dynamic IP (to be pinned at `10.10.12.50`) |
| **Personal PC** | Remote homelab admin over Tailscale | Anywhere with Internet |

Both APs use static IPs pinned on the MikroTik: ZTE `192.168.4.3`, Aruba `10.10.12.3`.

### Networks

| Network | Subnet | Served by | Used for |
|---|---|---|---|
| <span style={{color: '#00ACC1'}}>■</span> Family | `192.168.4.0/24` | ZTE E1600 | Phones, TV and family devices |
| <span style={{color: '#1E88E5'}}>■</span> Work | `10.10.12.0/24` | Aruba 325 | My work, the old homelab laptop |
| <span style={{color: '#E53935'}}>■</span> IoT | `192.168.10.0/24` | Aruba 325 | Cameras, Wi-Fi switches |
| <span style={{color: '#43A047'}}>■</span> Homelab | `10.10.50.0/24` | `ether4` (wired) | ThinkCentre M710q and its VMs/LXCs |

### What the MikroTik does

| Function | Summary |
|---|---|
| **PPPoE** | Dials VNPT to get Internet access (the modem is in bridge mode) |
| **DHCP** | Hands out IPs on every network |
| **VLAN** | Separates Work and IoT even though both come from the same Aruba AP |
| **Firewall** | Blocks IoT and family devices from reaching Work and Homelab. See [Firewall policy](/docs/reference/firewall-policy) |
| **Internal DNS** | Resolves domains such as `pve.home.lab`. See [chapter 6](/docs/journey/internal-dns) |

## 2. The two homelab machines

```mermaid
flowchart LR
  subgraph OLD["Old laptop · Ubuntu · Wi-Fi Work"]
    direction TB
    UB@{ device: "ubuntu:64", label: "<b>Ubuntu</b>" }
    DK@{ device: "docker", label: "<b>Docker</b>" }
    K3@{ device: "k3s", label: "<b>K3s</b>" }
    CFD2@{ device: "cloudflared", label: "<b>cloudflared</b>" }
    UB --> DK
    UB --> K3
    UB --> CFD2
  end
  subgraph NEW["ThinkCentre M710q · Proxmox · wired"]
    direction TB
    PVE@{ device: "proxmox:64", label: "<b>Proxmox VE</b>" }
    LXC@{ device: "lxc", label: "<b>LXC</b>" }
    VM@{ device: "vm", label: "<b>VM</b>" }
    PVE --> LXC
    PVE --> VM
  end
  OLD e1@-.->|upgrade| NEW
  class e1 eLab
  class OLD zMain
  class NEW zLab
```

| | Old laptop | ThinkCentre M710q |
|---|---|---|
| **Stage** | First homelab | Main homelab, bought later |
| **OS** | Ubuntu | Proxmox VE |
| **Network** | Work Wi-Fi (`10.10.12.0/24`) | Wired to the MikroTik (`10.10.50.0/24`) |
| **Running** | K3s worker (`dell-worker`), Docker (Immich, price checker), Tailscale, cloudflared | 5 LXCs and 1 VM (details below) |
| **Weak spot** | Depends on Wi-Fi, battery and sleep settings | No UPS yet |

### Old laptop

This is where it all started: a **Dell Inspiron 15 5559** (Core i5, 16 GB RAM) I no longer used, now running **Ubuntu Server** and **Docker** for Immich, a daily price checker and personal projects, plus a dedicated 256 GB SSD attached over USB for photos. Immich uses its own PostgreSQL inside Docker. Later the laptop also ran **K3s** (formerly the master, now worker `dell-worker`), a **cloudflared** connector to expose services to the Internet and **Tailscale** (tailnet name `homelab-master`). Details in [chapter 3](/docs/journey/old-laptop).

### ThinkCentre M710q

As my needs grew, the laptop hit its limits: flaky Wi-Fi, unexpected sleep and little room to grow. So I bought a **Lenovo ThinkCentre M710q** mini PC, installed **Proxmox VE** and split the work into small LXCs and VMs, each doing one job. Why I picked this machine is covered in [chapter 5](/docs/journey/mini-pc-proxmox).

## 3. Inside the ThinkCentre M710q

| Component | Spec |
|---|---|
| **CPU** | Intel Xeon E3-1225 |
| **RAM** | 32 GB |
| **Disk 1** | NVMe 256 GB |
| **Disk 2** | SSD 128 GB |
| **Hypervisor** | Proxmox VE |
| **Host IP** | `10.10.50.10` |

:::caution TODO
- Which disk holds Proxmox and which holds VM/LXC disks, Proxmox version.
- Double check the exact CPU model (v5 or v6): the M710q uses a B250 chipset, which normally does not support Xeon E3.
:::

```mermaid
flowchart LR
  CF@{ device: "cloudflare", label: "<b>Cloudflare</b>" }
  subgraph HOST["ThinkCentre M710q · Proxmox VE · 10.10.50.10"]
    CFD@{ device: "cloudflared", label: "<b>cloudflared</b><br/>LXC · .111" }
    CADDY@{ device: "caddy", label: "<b>Caddy</b><br/>LXC · .20" }
    UI@{ device: "proxmox", label: "<b>Proxmox UI</b><br/>:8006" }
    TS@{ device: "tailscale", label: "<b>Tailscale</b><br/>LXC · .40" }
    KC@{ device: "keycloak", label: "<b>Keycloak</b><br/>LXC · .50" }
    VM1@{ device: "k3s", label: "<b>K3s master</b><br/>VM · .30" }
    PG@{ device: "postgresql", label: "<b>PostgreSQL</b><br/>LXC · .25" }
  end
  TSN@{ device: "tailscale", label: "<b>Tailnet</b>" }
  CF e1@-->|Tunnel| CFD
  TSN e6@-->|subnet route| TS
  CFD e2@--> CADDY
  TS e7@--> CADDY
  CADDY e3@--> UI
  CADDY e4@--> KC
  VM1 e5@-.->|5432| PG
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e6@{ animate: true }
  e7@{ animate: true }
  class e1,e6 ePublic
  class e2,e3,e4,e7 eLab
  class e5 eDb
  class HOST zLab
```

### Running services

| Service | Type | Address | Role | Read more |
|---|---|---|---|---|
| **Proxmox VE** | Host | `10.10.50.10:8006` · `pve.home.lab` · `pve.quocdinh.dev` | Manages every VM and LXC | [Chapter 5](/docs/journey/mini-pc-proxmox) |
| **Caddy** | LXC | `10.10.50.20` | Reverse proxy, the single entry point for services | [Chapter 7](/docs/journey/caddy-reverse-proxy) |
| **PostgreSQL** | LXC | `10.10.50.25:5432` | Shared database, one DB and role per app. No data yet | [Chapter 8](/docs/journey/postgresql) |
| **K3s** | VM | `10.10.50.30` | K3s server (master), the Dell is a worker. No workloads yet | [Chapter 10](/docs/journey/k3s-roadmap) |
| **Tailscale** | LXC | `10.10.50.40` | Subnet router for `10.10.12.0/24` and `10.10.50.0/24` | [Chapter 11](/docs/journey/tailscale) |
| **Keycloak** | LXC | `10.10.50.50:8080` · `auth.quocdinh.dev` | Single sign-on. Not configured yet | TODO |
| **cloudflared** | LXC | `10.10.50.111` | Cloudflare Tunnel, shares one tunnel with the connector on the Dell | [Chapter 4](/docs/journey/cloudflare-tunnel) |

Boot order after a power outage: PostgreSQL, Caddy, cloudflared, Tailscale, Keycloak, then the K3s VM. The reasoning is in [chapter 5](/docs/journey/mini-pc-proxmox).

## How to read this documentation

- **[Journey](/docs/journey/starting-point)**: read in order. Each chapter is one stage and answers three questions: what was the problem, why this solution, and how it was done.
- **[Reference](/docs/reference/architecture-overview)**: architecture overview, IP plan, firewall, DNS records and hardware list, for quick lookups.
