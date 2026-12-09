import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Layout from '@theme/Layout';
import Translate, {translate} from '@docusaurus/Translate';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import styles from './index.module.css';

type Status = 'done' | 'doing' | 'planned';
type Host = 'laptop' | 'm710q' | 'network' | 'k3s';

type Task = {
  id: string;
  icon: string;
  status: Status;
  host: Host;
  title: string;
  desc: string;
  to?: string;
};

// Cập nhật trạng thái ở đây khi hoàn thành thêm một việc.
const getTasks = (): Task[] => [
  {
    id: 'network', icon: 'mikrotik', status: 'done', host: 'network', to: '/docs/journey/network-segmentation',
    title: translate({id: 'home.task.network.t', message: 'Tách mạng với MikroTik'}),
    desc: translate({id: 'home.task.network.d', message: 'Modem VNPT bridge, MikroTik lo PPPoE, DHCP, VLAN, firewall.'}),
  },
  {
    id: 'start', icon: 'laptop', status: 'done', host: 'laptop', to: '/docs/journey/old-laptop',
    title: translate({id: 'home.task.start.t', message: 'Laptop cũ: Ubuntu, Docker, Immich'}),
    desc: translate({id: 'home.task.start.d', message: 'Hồi sinh laptop gần 10 tuổi: lưu ảnh Immich, chạy service hằng ngày.'}),
  },
  {
    id: 'tunnel', icon: 'cloudflared', status: 'done', host: 'laptop', to: '/docs/journey/cloudflare-tunnel',
    title: translate({id: 'home.task.tunnel.t', message: 'Cloudflare Tunnel'}),
    desc: translate({id: 'home.task.tunnel.d', message: 'Public service ra Internet mà không mở port.'}),
  },
  {
    id: 'proxmox', icon: 'proxmox', status: 'done', host: 'm710q', to: '/docs/journey/mini-pc-proxmox',
    title: translate({id: 'home.task.proxmox.t', message: 'ThinkCentre M710q + Proxmox'}),
    desc: translate({id: 'home.task.proxmox.d', message: 'Mini PC chạy 24/7 bằng dây LAN, chia thành LXC và VM.'}),
  },
  {
    id: 'dns', icon: 'dns', status: 'done', host: 'network', to: '/docs/journey/internal-dns',
    title: translate({id: 'home.task.dns.t', message: 'DNS nội bộ'}),
    desc: translate({id: 'home.task.dns.d', message: 'Gõ pve.home.lab thay vì nhớ IP và port.'}),
  },
  {
    id: 'caddy', icon: 'caddy', status: 'done', host: 'm710q', to: '/docs/journey/caddy-reverse-proxy',
    title: translate({id: 'home.task.caddy.t', message: 'Caddy reverse proxy'}),
    desc: translate({id: 'home.task.caddy.d', message: 'Một cửa vào chung cho mọi service.'}),
  },
  {
    id: 'postgres', icon: 'postgresql', status: 'done', host: 'm710q', to: '/docs/journey/postgresql',
    title: translate({id: 'home.task.postgres.t', message: 'PostgreSQL'}),
    desc: translate({id: 'home.task.postgres.d', message: 'Database dùng chung, mỗi app một DB và role.'}),
  },
  {
    id: 'k3s', icon: 'k3s', status: 'done', host: 'laptop', to: '/docs/journey/k3s-roadmap',
    title: translate({id: 'home.task.k3s.t', message: 'K3s trên laptop cũ'}),
    desc: translate({id: 'home.task.k3s.d', message: 'Cluster Kubernetes nhẹ để học và chạy thử workload.'}),
  },
  {
    id: 'backup', icon: 'ups', status: 'doing', host: 'm710q', to: '/docs/journey/backup-resilience',
    title: translate({id: 'home.task.backup.t', message: 'Backup & UPS'}),
    desc: translate({id: 'home.task.backup.d', message: 'Hai lớp backup cho PostgreSQL, thêm UPS để tránh mất điện đột ngột.'}),
  },
  {
    id: 'opentofu', icon: 'opentofu', status: 'planned', host: 'k3s',
    title: translate({id: 'home.task.opentofu.t', message: 'Hạ tầng bằng code với OpenTofu'}),
    desc: translate({id: 'home.task.opentofu.d', message: 'Khai báo VM, LXC và DNS bằng code thay vì bấm tay.'}),
  },
  {
    id: 'argocd', icon: 'argocd', status: 'planned', host: 'k3s',
    title: translate({id: 'home.task.argocd.t', message: 'GitOps với Argo CD'}),
    desc: translate({id: 'home.task.argocd.d', message: 'Deploy ứng dụng lên K3s tự động từ Git.'}),
  },
];

const getStatusLabel = (): Record<Status, string> => ({
  done: translate({id: 'home.status.done', message: 'Đã xong'}),
  doing: translate({id: 'home.status.doing', message: 'Đang làm'}),
  planned: translate({id: 'home.status.planned', message: 'Sắp tới'}),
});

const getHostLabel = (): Record<Host, string> => ({
  laptop: translate({id: 'home.host.laptop', message: 'Laptop cũ'}),
  m710q: 'M710q',
  network: translate({id: 'home.host.network', message: 'Mạng'}),
  k3s: 'K3s',
});

function Hero() {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={styles.hero}>
      <div className={clsx('container', styles.heroInner)}>
        <div className={styles.heroText}>
          <span className={styles.badge}>
            <span className={styles.pulseDot} />
            <Translate id="home.badge">Đang hoàn thiện mỗi ngày</Translate>
          </span>
          <h1 className={styles.heroTitle}>{siteConfig.title}</h1>
          <p className={styles.heroSubtitle}>
            <Translate id="home.subtitle">
              Homelab của mình chưa bao giờ "xong". Mỗi tuần mình lại thêm một service, sửa một
              quyết định cũ hay học thêm một điều mới. Trang này ghi lại toàn bộ quá trình đó, từ
              lúc chưa có gì đến hệ thống đang chạy 24/7 ở nhà.
            </Translate>
          </p>
          <div className={styles.heroButtons}>
            <Link className="button button--primary button--lg" to="/docs/intro">
              <Translate id="home.start">Bắt đầu đọc</Translate>
            </Link>
            <Link className="button button--secondary button--lg" to="/docs/reference/architecture-overview">
              <Translate id="home.overview">Xem sơ đồ tổng thể</Translate>
            </Link>
          </div>
        </div>
        <img
          className={styles.heroImage}
          src={useBaseUrl('/img/illustrations/hero.svg')}
          alt={translate({id: 'home.hero.alt', message: 'Minh họa homelab: router, mini PC và các service kết nối lên cloud'})}
        />
      </div>
    </header>
  );
}

function Split({
  image,
  alt,
  reverse,
  children,
}: {
  image: string;
  alt: string;
  reverse?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={styles.section}>
      <div className={clsx('container', styles.split, reverse && styles.splitReverse)}>
        <img className={styles.splitImage} src={useBaseUrl(image)} alt={alt} loading="lazy" />
        <div className={styles.splitText}>{children}</div>
      </div>
    </section>
  );
}

function TaskCard({
  task,
  index,
  statusLabel,
  hostLabel,
}: {
  task: Task;
  index: number;
  statusLabel: string;
  hostLabel: string;
}) {
  const icon = useBaseUrl(`/img/devices/${task.icon}.svg`);
  const body = (
    <>
      <span className={styles.cardTop}>
        <img className={styles.cardIcon} src={icon} alt="" loading="lazy" />
        <span className={styles.cardNumber}>{String(index + 1).padStart(2, '0')}</span>
        <span className={styles.cardStatus} title={statusLabel}>
          <span className={styles.cardStatusDot} />
          {statusLabel}
        </span>
      </span>
      <span className={styles.cardTitle}>{task.title}</span>
      <span className={styles.cardDesc}>{task.desc}</span>
      <span className={styles.cardFooter}>
        <span className={styles.cardHost}>{hostLabel}</span>
        {task.to && <span className={styles.cardMore} aria-hidden>→</span>}
      </span>
    </>
  );
  return (
    <li className={clsx(styles.card, styles[task.status])}>
      {task.to ? (
        <Link to={task.to} className={styles.cardInner}>{body}</Link>
      ) : (
        <div className={styles.cardInner}>{body}</div>
      )}
    </li>
  );
}

function Journey() {
  const tasks = getTasks();
  const statusLabel = getStatusLabel();
  const hostLabel = getHostLabel();
  const legend: Status[] = ['done', 'doing', 'planned'];

  return (
    <section className={clsx(styles.section, styles.sectionAlt)}>
      <div className="container">
        <h2 className={styles.sectionTitle}>
          <Translate id="home.journey.title">Hành trình đến hiện tại</Translate>
        </h2>
        <p className={styles.sectionLead}>
          <Translate id="home.journey.lead">
            Các việc được đánh số theo đúng thứ tự mình đã làm. Đọc từ 01 trở đi để thấy homelab lớn
            dần lên, bấm vào từng thẻ để mở chương tương ứng.
          </Translate>
        </p>

        <ul className={styles.legend}>
          {legend.map((s) => (
            <li key={s} className={styles[s]}>
              <span className={styles.cardStatusDot} />
              {statusLabel[s]}
            </li>
          ))}
        </ul>

        <ol className={styles.taskGrid}>
          {tasks.map((t, i) => (
            <TaskCard
              key={t.id}
              task={t}
              index={i}
              statusLabel={statusLabel[t.status]}
              hostLabel={hostLabel[t.host]}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

export default function Home(): React.ReactElement {
  const {siteConfig} = useDocusaurusContext();
  return (
    <Layout
      title={translate({id: 'home.title', message: 'Hành trình xây homelab'})}
      description={siteConfig.tagline}>
      <Hero />
      <main>
        <Split
          image="/img/illustrations/building.svg"
          alt={translate({id: 'home.why.alt', message: 'Minh họa homelab đang được hoàn thiện'})}>
          <h2 className={styles.sectionTitle}>
            <Translate id="home.why.title">Một homelab vẫn đang lớn lên</Translate>
          </h2>
          <p>
            <Translate id="home.why.p1">
              Mọi thứ bắt đầu từ một chiếc laptop cũ gần 10 năm tuổi nằm không trong góc nhà. Thay vì
              bỏ đi, mình cài Ubuntu, chạy thử vài container Docker, và từ đó nảy ra ý tưởng tự tìm
              tòi, tự build một hệ thống homelab cho riêng mình.
            </Translate>
          </p>
          <p>
            <Translate id="home.why.p1b">
              Dần dần homelab có thêm router MikroTik để tách mạng, một mini PC ThinkCentre M710q
              chạy Proxmox, DNS nội bộ, reverse proxy, Cloudflare Tunnel, PostgreSQL và K3s. Danh
              sách việc cần làm vẫn còn dài: backup tốt hơn, UPS, rồi tự động hóa bằng OpenTofu và
              Argo CD.
            </Translate>
          </p>
          <p>
            <Translate id="home.why.p2">
              Thay vì chỉ ghi chú cho riêng mình, mình viết lại thành tài liệu công khai. Mỗi chương
              không chỉ có lệnh và file cấu hình mà còn có lý do đằng sau từng quyết định, kể cả
              những chỗ mình đã làm sai rồi phải sửa.
            </Translate>
          </p>
        </Split>

        <Split
          reverse
          image="/img/illustrations/audience.svg"
          alt={translate({id: 'home.who.alt', message: 'Minh họa người đang lên ý tưởng xây homelab'})}>
          <h2 className={styles.sectionTitle}>
            <Translate id="home.who.title">Trang này dành cho ai?</Translate>
          </h2>
          <p>
            <Translate id="home.who.lead">
              Nếu bạn đang có ý định tự xây một homelab, bạn có thể dùng trang này làm tài liệu tham
              khảo, đặc biệt khi bạn:
            </Translate>
          </p>
          <ul className={styles.checkList}>
            <li><Translate id="home.who.l1">Muốn tự host service ở nhà thay vì thuê cloud</Translate></li>
            <li><Translate id="home.who.l2">Đang phân vân nên mua thiết bị gì, bắt đầu từ đâu</Translate></li>
            <li><Translate id="home.who.l3">Muốn public service ra Internet mà không mở port trên router</Translate></li>
            <li><Translate id="home.who.l4">Muốn có môi trường thật để học Linux, mạng, ảo hóa và Kubernetes</Translate></li>
          </ul>
          <p className={styles.note}>
            <Translate id="home.who.note">
              Đây là cách mình làm cho nhà mình, không phải cách duy nhất. Hãy chọn những phần hợp với
              nhu cầu và thiết bị của bạn.
            </Translate>
          </p>
        </Split>

        <Journey />

        <Split
          image="/img/illustrations/prerequisites.svg"
          alt={translate({id: 'home.pre.alt', message: 'Minh họa terminal, file cấu hình và sơ đồ mạng'})}>
          <h2 className={styles.sectionTitle}>
            <Translate id="home.pre.title">Trước khi bắt đầu</Translate>
          </h2>
          <p>
            <Translate id="home.pre.lead">
              Tài liệu này không dạy IT từ con số 0. Để theo kịp, bạn nên có sẵn một số kiến thức nền
              tảng sau:
            </Translate>
          </p>
          <ul className={styles.preList}>
            <li>
              <strong><Translate id="home.pre.linux.t">Dòng lệnh Linux</Translate></strong>
              <span><Translate id="home.pre.linux.d">SSH vào máy, di chuyển thư mục, sửa file bằng nano hoặc vim, dùng systemctl.</Translate></span>
            </li>
            <li>
              <strong><Translate id="home.pre.net.t">Mạng cơ bản</Translate></strong>
              <span><Translate id="home.pre.net.d">IP, subnet (CIDR), gateway, DNS, port, NAT là gì và dùng để làm gì.</Translate></span>
            </li>
            <li>
              <strong><Translate id="home.pre.code.t">Code cơ bản</Translate></strong>
              <span><Translate id="home.pre.code.d">Đọc hiểu và chỉnh được file cấu hình (YAML, Caddyfile), viết được script bash đơn giản.</Translate></span>
            </li>
            <li>
              <strong><Translate id="home.pre.virt.t">Ảo hóa và container</Translate></strong>
              <span><Translate id="home.pre.virt.d">Phân biệt được VM, LXC và Docker container ở mức khái niệm.</Translate></span>
            </li>
          </ul>
          <p className={styles.note}>
            <Translate id="home.pre.note">
              Chưa vững phần nào thì cũng đừng lo. Bạn vẫn đọc được để nắm hướng đi, rồi học bổ sung
              song song khi bắt tay vào làm.
            </Translate>
          </p>
        </Split>

        <section className={styles.cta}>
          <div className="container">
            <h2 className={styles.sectionTitle}>
              <Translate id="home.cta.title">Bắt đầu từ chương đầu tiên</Translate>
            </h2>
            <p className={styles.sectionLead}>
              <Translate id="home.cta.lead">
                Đọc theo thứ tự để thấy homelab lớn dần lên qua từng quyết định.
              </Translate>
            </p>
            <Link className="button button--primary button--lg" to="/docs/journey/starting-point">
              <Translate id="home.cta.button">Chương 1: Điểm xuất phát</Translate>
            </Link>
          </div>
        </section>
      </main>
    </Layout>
  );
}
