import React from 'react';
import clsx from 'clsx';
import Link from '@docusaurus/Link';
import Translate, {translate} from '@docusaurus/Translate';
import useBaseUrl from '@docusaurus/useBaseUrl';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import AffiliateDisclosure from '@site/src/components/AffiliateDisclosure';
import products from '@site/src/data/products.json';
import styles from './styles.module.css';

export type Product = {
  id: string;
  name: string;
  /** Ảnh trong /static, vd. "/img/affiliate/aruba-325.jpg". null thì dùng icon thiết bị. */
  image: string | null;
  fallbackIcon?: string;
  condition: 'used' | 'new';
  status: 'owned' | 'planned';
  /** Giá VNĐ (số). null nếu chưa có. */
  price: number | null;
  priceApprox?: boolean;
  /** Thời điểm mua, vd. "03/2026". */
  priceDate: string | null;
  url: string;
  store: string;
  /** Chương giới thiệu sản phẩm. */
  chapter?: string;
  vi: {role: string; specs: string[]};
  en: {role: string; specs: string[]};
};

const ALL = products as Product[];

export function getProducts(ids?: string[]): Product[] {
  if (!ids) return ALL;
  return ids.map((id) => {
    const p = ALL.find((x) => x.id === id);
    if (!p) throw new Error(`Không tìm thấy sản phẩm "${id}" trong src/data/products.json`);
    return p;
  });
}

export function formatPrice(p: Product): string | null {
  if (p.price == null) return null;
  return `${p.priceApprox ? '~' : ''}${p.price.toLocaleString('vi-VN')}₫`;
}

function useLocaleText(p: Product) {
  const {i18n} = useDocusaurusContext();
  return i18n.currentLocale === 'en' ? p.en : p.vi;
}

export default function ProductCard({product}: {product: Product}): React.ReactElement {
  const text = useLocaleText(product);
  const image = useBaseUrl(product.image ?? `/img/devices/${product.fallbackIcon ?? 'internet'}.svg`);
  const chapterUrl = product.chapter;
  const price = formatPrice(product);

  return (
    <div className={clsx(styles.card, product.status === 'planned' && styles.planned)}>
      <div className={clsx(styles.media, !product.image && styles.mediaIcon)}>
        <img src={image} alt={product.name} loading="lazy" />
        <div className={styles.badges}>
          {product.status === 'planned' && (
            <span className={clsx(styles.badge, styles.badgePlanned)}>
              <Translate id="product.planned">Dự kiến mua</Translate>
            </span>
          )}
        </div>
      </div>
      <div className={styles.body}>
        <div className={styles.name}>{product.name}</div>
        <div className={styles.role}>{text.role}</div>
        <ul className={styles.specs}>
          {text.specs.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
        <div className={styles.footer}>
          <div className={styles.priceBox}>
            {price ? (
              <span className={styles.price}>{price}</span>
            ) : (
              <span className={styles.priceUnknown}>
                <Translate id="product.priceUnknown">Đang cập nhật giá</Translate>
              </span>
            )}
            {product.priceDate && <span className={styles.priceDate}>{product.priceDate}</span>}
          </div>
          <a
            className={styles.button}
            href={product.url}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer">
            <Translate id="productCard.view" values={{store: product.store}}>
              {'Xem trên {store}'}
            </Translate>{' '}
            ↗
          </a>
        </div>
        {chapterUrl && (
          <Link className={styles.chapterLink} to={chapterUrl}>
            <Translate id="product.chapter">Đọc chương giới thiệu</Translate> →
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * Thẻ sản phẩm nằm ngang, đặt ngay trong nội dung chương:
 *   <ProductInline id="mikrotik-hex-rb750gr3" />
 */
export function ProductInline({id}: {id: string}): React.ReactElement {
  const [product] = getProducts([id]);
  const text = useLocaleText(product);
  const image = useBaseUrl(product.image ?? `/img/devices/${product.fallbackIcon ?? 'internet'}.svg`);
  const price = formatPrice(product);
  return (
    <a
      className={styles.inline}
      href={product.url}
      target="_blank"
      rel="sponsored nofollow noopener noreferrer">
      <span className={clsx(styles.inlineMedia, !product.image && styles.mediaIcon)}>
        <img src={image} alt={product.name} loading="lazy" />
      </span>
      <span className={styles.inlineBody}>
        <span className={styles.inlineName}>{product.name}</span>
        <span className={styles.inlineRole}>{text.role}</span>
        <span className={styles.inlineChips}>
          {text.specs.map((spec) => (
            <span key={spec} className={styles.chip}>
              {spec}
            </span>
          ))}
        </span>
      </span>
      <span className={styles.inlineAside}>
        {price ? (
          <span className={styles.inlinePrice}>{price}</span>
        ) : (
          <span className={styles.priceUnknown}>
            <Translate id="product.priceUnknown">Đang cập nhật giá</Translate>
          </span>
        )}
        <span className={styles.inlineButton}>
          <Translate id="productCard.view" values={{store: product.store}}>
            {'Xem trên {store}'}
          </Translate>
          <span className={styles.inlineArrow} aria-hidden>
            →
          </span>
        </span>
      </span>
    </a>
  );
}

export function ProductGrid({children}: {children: React.ReactNode}): React.ReactElement {
  return <div className={styles.grid}>{children}</div>;
}

/**
 * Lưới sản phẩm đọc từ src/data/products.json.
 *   <Products ids={['mikrotik-hex-rb750gr3', 'zte-e1600']} />   // chỉ các sản phẩm này
 *   <Products />                                                  // tất cả
 *   <Products status="planned" />                                 // lọc theo trạng thái
 */
export function Products({
  ids,
  status,
  hideChapterLink,
  disclosure = true,
}: {
  ids?: string[];
  status?: Product['status'];
  hideChapterLink?: boolean;
  disclosure?: boolean;
}): React.ReactElement {
  let list = getProducts(ids);
  if (status) list = list.filter((p) => p.status === status);
  return (
    <div className={styles.section}>
      {disclosure && <AffiliateDisclosure />}
      <ProductGrid>
        {list.map((p) => (
          <ProductCard key={p.id} product={hideChapterLink ? {...p, chapter: undefined} : p} />
        ))}
      </ProductGrid>
    </div>
  );
}

/** Bảng tổng chi phí, tự cộng giá các sản phẩm đã mua. */
export function ProductCostTable(): React.ReactElement {
  const {i18n} = useDocusaurusContext();
  const owned = ALL.filter((p) => p.status === 'owned');
  const known = owned.filter((p) => p.price != null);
  const total = known.reduce((sum, p) => sum + (p.price ?? 0), 0);
  const missing = owned.length - known.length;
  const isEn = i18n.currentLocale === 'en';
  return (
    <table>
      <thead>
        <tr>
          <th><Translate id="product.table.device">Thiết bị</Translate></th>
          <th><Translate id="product.table.role">Vai trò</Translate></th>
          <th><Translate id="product.table.condition">Tình trạng</Translate></th>
          <th><Translate id="product.table.price">Giá</Translate></th>
        </tr>
      </thead>
      <tbody>
        {owned.map((p) => (
          <tr key={p.id}>
            <td><a href={p.url} target="_blank" rel="sponsored nofollow noopener noreferrer">{p.name}</a></td>
            <td>{isEn ? p.en.role : p.vi.role}</td>
            <td>
              {p.condition === 'used'
                ? translate({id: 'product.used', message: 'Hàng cũ'})
                : translate({id: 'product.new', message: 'Hàng mới'})}
            </td>
            <td>{formatPrice(p) ?? 'TODO'}</td>
          </tr>
        ))}
        <tr>
          <td colSpan={3}>
            <strong><Translate id="product.table.total">Tổng</Translate></strong>
            {missing > 0 && (
              <span className={styles.totalNote}>
                {' '}
                <Translate id="product.table.missing" values={{count: missing}}>
                  {'(chưa tính {count} thiết bị chưa có giá)'}
                </Translate>
              </span>
            )}
          </td>
          <td>
            <strong>~{total.toLocaleString('vi-VN')}₫</strong>
          </td>
        </tr>
      </tbody>
    </table>
  );
}
