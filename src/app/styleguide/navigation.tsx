import Link from 'next/link'
import { Breadcrumbs } from '../../ui/Breadcrumbs'
import { Header } from '../../ui/Header'
import { Pagination } from '../../ui/Pagination'
import { Tabs } from '../../ui/Tabs'
import { Section, Specimen } from './Specimen'

const href = '/styleguide'

export const header = {
  hrefs: { home: href, search: href, account: href, cart: href },
  labels: {
    home: 'Chợ Mây, về trang chủ',
    search: 'Tìm sản phẩm',
    placeholder: 'Tìm nón lá, gốm, cà phê…',
    submit: 'Tìm',
    tools: 'Tài khoản và giỏ hàng',
    account: 'Đăng nhập',
    cart: 'Giỏ hàng',
  },
}

const pages = (page: number) => ({
  page,
  pages: 4,
  href: () => href,
  labels: { nav: `Phân trang, mẫu ${page}`, previous: '← Trang trước', next: 'Trang sau →', status: `Trang ${page} / 4` },
})

export function Navigation() {
  return (
    <Section title="Điều hướng">
      <Specimen name="Đường dẫn" className="">
        <Breadcrumbs
          label="Đường dẫn"
          trail={[{ href, label: 'Trang chủ' }, { href, label: 'Thủ công' }, { label: 'Nón lá cọ đan tay' }]}
        />
      </Specimen>
      <Specimen name="Thẻ chuyển mục: mục đang xem có gạch chân màu thông" className="">
        <Tabs
          label="Đơn hàng theo trạng thái"
          tabs={[
            { href, label: 'Tất cả', current: true },
            { href, label: 'Chờ xác nhận' },
            { href, label: 'Đang giao' },
            { href, label: 'Đã giao' },
            { href, label: 'Đã hủy' },
          ]}
        />
      </Specimen>
      <Specimen name="Phân trang: trang đầu, trang giữa, trang cuối" className="grid gap-6">
        <Pagination {...pages(1)} />
        <Pagination {...pages(2)} />
        <Pagination {...pages(4)} />
      </Specimen>
      <Specimen name="Đầu trang khi giỏ trống, có thêm nút đổi ngôn ngữ" className="-mx-5 border-t border-line lg:-mx-8">
        <Header
          {...header}
          labels={{
            ...header.labels,
            search: 'Tìm sản phẩm, mẫu thứ hai',
            tools: 'Ngôn ngữ, tài khoản và giỏ hàng, mẫu thứ hai',
            cartSummary: 'Giỏ hàng, chưa có sản phẩm',
          }}
          cartCount={0}
        >
          <Link
            href={href}
            lang="en"
            className="tap inline-flex min-h-control items-center px-1 text-md font-medium underline-offset-4 hover:underline"
          >
            English
          </Link>
        </Header>
      </Specimen>
    </Section>
  )
}
