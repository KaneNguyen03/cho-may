import binhGom from '../../../design/looks/img/binh-gom.jpg'
import butMay from '../../../design/looks/img/but-may.jpg'
import caPheHat from '../../../design/looks/img/ca-phe-hat.jpg'
import cocSu from '../../../design/looks/img/coc-su.jpg'
import dauTay from '../../../design/looks/img/dau-tay.jpg'
import giayDa from '../../../design/looks/img/giay-da.jpg'
import gioMay from '../../../design/looks/img/gio-may.jpg'
import matOng from '../../../design/looks/img/mat-ong.jpg'
import nonLa from '../../../design/looks/img/non-la.jpg'
import ot from '../../../design/looks/img/ot.jpg'
import senDa from '../../../design/looks/img/sen-da.jpg'
import taiNghe from '../../../design/looks/img/tai-nghe.jpg'
import tieuDen from '../../../design/looks/img/tieu-den.jpg'
import tuiDa from '../../../design/looks/img/tui-da.jpg'
import { CategoryChip } from '../../ui/CategoryChip'
import { DealCard } from '../../ui/DealCard'
import { Price } from '../../ui/Price'
import { ProductCard } from '../../ui/ProductCard'
import { Skeleton } from '../../ui/Skeleton'
import { Stars } from '../../ui/Stars'
import { Section, Specimen, wrap } from './Specimen'

const href = '/styleguide'
const was = (vnd: number) => ({ vnd, label: 'Giá gốc' })

const products = [
  { photo: nonLa, alt: 'Chiếc nón lá cọ màu vàng nâu nhìn từ trên xuống', name: 'Nón lá cọ đan tay', place: 'Yên Bái', price: <Price locale="vi" vnd={95000} />, rating: '4,9', sold: 'Đã bán 3,2k' },
  { photo: gioMay, alt: 'Giỏ mây đan đựng đầy táo xanh trên bàn gỗ', name: 'Giỏ mây đan có quai', place: 'Quảng Nam', price: <Price locale="vi" vnd={185000} />, rating: '4,8', sold: 'Đã bán 920' },
  { photo: binhGom, alt: 'Những chiếc bình gốm men xanh ngọc xếp cạnh nhau', name: 'Bình gốm men ngọc cổ nhỏ', place: 'Bình Dương', price: <Price locale="vi" vnd={240000} />, rating: '4,9', sold: 'Đã bán 640' },
  { photo: taiNghe, alt: 'Tai nghe chụp tai màu đen đặt trên mặt bàn gỗ', name: 'Tai nghe chụp tai đệm da', place: 'Hà Nội', price: <Price locale="vi" vnd={690000} />, rating: '4,6', sold: 'Đã bán 1,5k' },
  { photo: senDa, alt: 'Cây sen đá móng rồng lá nhọn trong chậu sứ trắng', name: 'Sen đá móng rồng chậu sứ', place: 'Đà Lạt', price: <Price locale="vi" vnd={49000} was={was(65000)} />, rating: '4,9', sold: 'Đã bán 5,7k' },
  { photo: tuiDa, alt: 'Túi du lịch da nâu đặt trên nền đất', name: 'Túi du lịch da bò sáp', place: 'Đà Nẵng', price: <Price locale="vi" vnd={1890000} /> },
]

const deals = [
  { photo: dauTay, alt: 'Khay dâu tây chín đỏ nhìn từ trên xuống', name: 'Dâu tây Đà Lạt 500 g', vnd: 79000, was: was(120000), left: 'Còn 18 suất' },
  { photo: caPheHat, alt: 'Hạt cà phê rang nâu trên mặt gỗ', name: 'Cà phê Robusta rang mộc 500 g', vnd: 119000, was: was(160000), left: 'Còn 42 suất' },
  { photo: tieuDen, alt: 'Hạt tiêu đen đựng trong bát đá', name: 'Hạt tiêu đen Phú Quốc 200 g', vnd: 59000, was: was(85000), left: 'Còn 27 suất' },
  { photo: ot, alt: 'Rổ ớt chỉ thiên đỏ và xanh', name: 'Ớt chỉ thiên tươi 300 g', vnd: 19000, was: was(28000), left: 'Còn 64 suất' },
  { photo: cocSu, alt: 'Cốc sứ sọc vàng trắng đang bốc hơi trên bàn', name: 'Cốc sứ sọc vàng 300 ml', vnd: 69000, was: was(99000), left: 'Còn 12 suất' },
  { photo: matOng, alt: 'Hũ mật ong thủy tinh đặt trên thớt gỗ', name: 'Mật ong hoa nhãn 350 ml', vnd: 129000, was: was(165000), left: 'Còn 35 suất' },
]

const categories = [
  { photo: giayDa, name: 'Thời trang' },
  { photo: binhGom, name: 'Nhà cửa' },
  { photo: caPheHat, name: 'Đặc sản' },
  { photo: taiNghe, name: 'Điện tử' },
  { photo: nonLa, name: 'Thủ công' },
  { photo: butMay, name: 'Văn phòng phẩm' },
  { photo: senDa, name: 'Cây cảnh' },
  { name: 'Đồ gỗ' },
]

export function Cards() {
  return (
    <>
      <Section title="Thẻ sản phẩm">
        <Specimen
          name="Thường, đang giảm giá, chưa có đánh giá, đang tải"
          className="grid grid-cols-2 gap-x-4 gap-y-7.5 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-4 lg:gap-x-8 lg:gap-y-13"
        >
          {products.map(({ rating, sold, ...card }) => (
            <ProductCard key={card.name} href={href} {...card}>
              {rating && (
                <Stars label={`${rating} trên 5 sao`}>
                  {rating}
                </Stars>
              )}
              {sold && <span>{sold}</span>}
            </ProductCard>
          ))}
          <div aria-hidden="true">
            <Skeleton className="aspect-4/5" />
            <Skeleton className="mt-3 h-5 w-4/5" />
            <Skeleton className="mt-2 h-4 w-1/3" />
            <Skeleton className="mt-3 h-5 w-2/5" />
          </div>
        </Specimen>
      </Section>
      <div className="mt-10 bg-pine py-9 text-on-pine lg:mt-18 lg:py-14">
        <section className={wrap}>
          <h2 className="font-serif text-3xl/display font-semibold italic lg:text-4xl/display">Thẻ chợ chớp</h2>
          <p className="text-md">Nằm trên dải màu thông, nên vòng tiêu điểm đổi sang vàng đất.</p>
          <div className="-mx-5 mt-5.5 flex gap-3.5 overflow-x-auto px-5 py-1.5 [scrollbar-width:none] lg:mx-0 lg:mt-7.5 lg:grid lg:grid-cols-6 lg:gap-5 lg:overflow-visible lg:p-0">
            {deals.map((deal) => (
              <div key={deal.name} className="w-41 shrink-0 lg:w-auto">
                <DealCard href={href} locale="vi" {...deal} />
              </div>
            ))}
          </div>
        </section>
      </div>
      <Section title="Danh mục">
        <Specimen
          name="Ảnh tròn, cuộn ngang trên điện thoại"
          className="-mx-1.5 flex gap-1 overflow-x-auto px-1.5 pt-2 pb-3.5 [scrollbar-width:none] lg:justify-between"
        >
          {categories.map((category) => (
            <CategoryChip key={category.name} href={href} {...category} />
          ))}
        </Specimen>
      </Section>
    </>
  )
}
