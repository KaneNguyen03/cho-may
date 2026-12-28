import type { Metadata } from 'next'
import { Footer } from '../../ui/Footer'
import { Header } from '../../ui/Header'
import { Cards } from './cards'
import { Controls } from './controls'
import { Details, Feedback } from './details'
import { Foundations } from './foundations'
import { Lists } from './lists'
import { header, Navigation } from './navigation'
import { wrap } from './Specimen'

export const metadata: Metadata = { title: 'Bảng mẫu · Chợ Mây', robots: { index: false } }

const href = '/styleguide'
const column = (title: string, labels: string[]) => ({ title, links: labels.map((label) => ({ href, label })) })

export default function StyleguidePage() {
  return (
    <>
      <Header {...header} labels={{ ...header.labels, cartSummary: 'Giỏ hàng, 3 sản phẩm' }} cartCount={3} />
      <main className="pb-14 lg:pb-22">
        <div className={`${wrap} pt-8 lg:pt-16`}>
          <p className="flex items-center gap-2.5 text-xs font-semibold tracking-[0.14em] text-pine uppercase before:h-px before:w-7 before:bg-current">
            Hệ thống thiết kế
          </p>
          <h1 className="mt-3.5 font-serif text-4xl/display font-semibold tracking-[-0.02em] lg:text-5xl/display">
            Bảng mẫu <em className="font-medium text-pine">Mây Tre</em>
          </h1>
          <p className="mt-4 max-w-[34em] text-lg">
            Mọi thành phần giao diện của Chợ Mây, mỗi thành phần ở từng trạng thái. Rê chuột hoặc nhấn Tab để xem
            trạng thái khi trỏ và khi nhận tiêu điểm.
          </p>
        </div>
        <Foundations />
        <Controls />
        <Details />
        <Cards />
        <Lists />
        <Navigation />
        <Feedback />
      </main>
      <Footer
        tagline="Chợ trực tuyến của những gian hàng nhỏ khắp ba miền."
        columns={[
          column('Về Chợ Mây', ['Giới thiệu', 'Tuyển dụng', 'Điều khoản sử dụng']),
          column('Người mua', ['Trung tâm trợ giúp', 'Theo dõi đơn hàng', 'Chính sách đổi trả']),
          column('Người bán', ['Mở gian hàng', 'Quy định bán hàng', 'Phí và thanh toán']),
        ]}
      >
        © 2026 Chợ Mây. Trang mẫu giao diện, không phải cửa hàng thật. Ảnh thuộc phạm vi công cộng (CC0), tác giả ghi
        trong design/looks/CREDITS.md.
      </Footer>
    </>
  )
}
