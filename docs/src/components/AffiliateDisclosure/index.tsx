import React from 'react';
import Admonition from '@theme/Admonition';
import Translate from '@docusaurus/Translate';

export default function AffiliateDisclosure(): React.ReactElement {
  return (
    <Admonition type="info" title="Affiliate">
      <Translate id="affiliate.disclosure">
        Một số link sản phẩm trong trang này là link affiliate Shopee. Bạn không phải trả thêm
        đồng nào; nếu mua qua link, mình nhận một khoản hoa hồng nhỏ để duy trì dự án. Giá ghi
        trong trang là giá tại thời điểm mình mua, giá hiện tại có thể khác.
      </Translate>
    </Admonition>
  );
}
