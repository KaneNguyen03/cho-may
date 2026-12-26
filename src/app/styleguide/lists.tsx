import gioMay from '../../../design/looks/img/gio-may.jpg'
import nonLa from '../../../design/looks/img/non-la.jpg'
import cocSu from '../../../design/looks/img/coc-su.jpg'
import binhGom from '../../../design/looks/img/binh-gom.jpg'
import { PhotoPicker } from '../../features/seller/PhotoPicker'
import { Button, ButtonLink } from '../../ui/Button'
import { Dialog } from '../../ui/Dialog'
import { List } from '../../ui/List'
import { Photo, type PhotoFile } from '../../ui/Photo'
import { Price } from '../../ui/Price'
import { StatusBadge } from '../../ui/StatusBadge'
import { Timeline } from '../../ui/Timeline'
import { Section, Specimen } from './Specimen'

const href = '/styleguide'
const products = [
  { name: 'Nón lá cọ đan tay', photo: nonLa, alt: 'Chiếc nón lá cọ màu vàng nâu nhìn từ trên xuống', state: <StatusBadge status="delivered">Đang bán</StatusBadge>, price: <Price locale="vi" vnd={95000} />, stock: 'Còn 40' },
  { name: 'Giỏ cói đi chợ', photo: gioMay, alt: 'Giỏ mây đan đựng đầy táo xanh trên bàn gỗ', state: <StatusBadge status="pending">Chờ duyệt</StatusBadge>, price: <Price locale="vi" vnd={150000} was={{ vnd: 180000, label: 'Giá gốc' }} />, stock: 'Còn 5' },
  { name: 'Cốc sứ sọc vàng 300 ml', photo: cocSu, alt: 'Cốc sứ sọc vàng trắng đang bốc hơi trên bàn', state: <StatusBadge status="cancelled">Bị từ chối</StatusBadge>, price: <Price locale="vi" vnd={99000} />, stock: 'Hết hàng' },
]
const fileOf = (photo: PhotoFile) => (typeof photo === 'string' ? photo : photo.src)
const library = [
  { photo: 'non-la', alt: 'Chiếc nón lá cọ màu vàng nâu nhìn từ trên xuống', src: fileOf(nonLa), srcSet: '' },
  { photo: 'gio-may', alt: 'Giỏ mây đan đựng đầy táo xanh trên bàn gỗ', src: fileOf(gioMay), srcSet: '' },
  { photo: 'coc-su', alt: 'Cốc sứ sọc vàng trắng đang bốc hơi trên bàn', src: fileOf(cocSu), srcSet: '' },
  { photo: 'binh-gom', alt: 'Những chiếc bình gốm men xanh ngọc xếp cạnh nhau', src: fileOf(binhGom), srcSet: '' },
]
const picker = { choose: 'Chọn ảnh từ thư viện', library: 'Thư viện ảnh', chosen: 'Đã chọn {count} trên {most}', cover: 'Ảnh bìa', remove: 'Bỏ ảnh {number}', doneChoosing: 'Xong', noPhoto: 'Chưa chọn ảnh nào.', close: 'Đóng' }

export function Lists() {
  return (
    <Section title="Danh sách, hộp thoại và tiến trình">
      <Specimen name="Danh sách: bảng trên màn hình rộng, thẻ xếp chồng trên điện thoại" className="">
        <List
          label="Sản phẩm của gian hàng"
          columns={[{ label: 'Sản phẩm', wide: true }, { label: 'Trạng thái' }, { label: 'Giá' }, { label: 'Kho' }, { label: 'Thao tác', wide: true, end: true }]}
          rows={products.map((product) => ({
            key: product.name,
            cells: [
              <div key="product" className="grid grid-cols-[4rem_1fr] items-center gap-3">
                <Photo photo={product.photo} alt={product.alt} width={400} height={500} className="aspect-4/5 w-full rounded-md bg-line object-cover" />
                <p className="font-serif text-lg/name font-semibold">{product.name}</p>
              </div>,
              product.state,
              product.price,
              product.stock,
              <ButtonLink key="edit" href={href} variant="quiet">
                Sửa<span className="sr-only"> {product.name}</span>
              </ButtonLink>,
            ],
          }))}
        />
      </Specimen>
      <Specimen name="Nhãn trạng thái: chờ, đã xác nhận, đang giao, xong, đã hủy">
        <StatusBadge status="pending">Chờ xác nhận</StatusBadge>
        <StatusBadge status="confirmed">Đã xác nhận</StatusBadge>
        <StatusBadge status="shipping">Đang giao</StatusBadge>
        <StatusBadge status="delivered">Đã giao</StatusBadge>
        <StatusBadge status="cancelled">Đã hủy</StatusBadge>
      </Specimen>
      <Specimen name="Hộp thoại xác nhận: mở bằng nút, đóng bằng nút ×, phím Esc hoặc bấm ra ngoài" className="grid max-w-xs gap-4">
        <Dialog open="Hủy đơn này" title="Hủy đơn từ Mây Tre Lá?" close="Đóng" variant="danger">
          <p className="mt-4">Hàng sẽ trở lại kho và tiền ví demo được hoàn lại.</p>
          <form method="dialog" className="mt-6 grid gap-2">
            <Button type="submit" variant="danger" className="w-full">
              Hủy đơn
            </Button>
            <Button type="submit" variant="quiet" className="w-full">
              Giữ đơn
            </Button>
          </form>
        </Dialog>
        <Dialog open="Đang hủy…" title="Hủy đơn từ Mây Tre Lá?" close="Đóng" variant="danger" pending>
          <p className="mt-4">Đang hủy đơn.</p>
        </Dialog>
      </Specimen>
      <Specimen name="Tiến trình đơn hàng: đang đi, và dừng lại vì bị hủy" className="grid gap-8 sm:grid-cols-2">
        <Timeline
          label="Tiến trình đơn đang giao"
          steps={[
            { label: 'Đã đặt hàng', note: '26/12/2026, 09:12', state: 'done' },
            { label: 'Người bán xác nhận', note: '26/12/2026, 10:40', state: 'done' },
            { label: 'Đang giao hàng', state: 'current' },
            { label: 'Đã giao hàng', state: 'upcoming' },
          ]}
        />
        <Timeline
          label="Tiến trình đơn đã hủy"
          steps={[
            { label: 'Đã đặt hàng', note: '26/12/2026, 09:12', state: 'done' },
            { label: 'Đã hủy', note: 'Người mua hủy đơn', state: 'stopped' },
          ]}
        />
      </Specimen>
      <Specimen name="Chọn ảnh từ thư viện: chưa chọn, đã chọn hai ảnh, báo lỗi" className="grid items-start gap-8 lg:grid-cols-3">
        <PhotoPicker name="empty" label="Ảnh gian hàng" hint="Chọn một ảnh trong thư viện." library={library} chosen={[]} most={1} text={picker} />
        <PhotoPicker name="two" label="Ảnh sản phẩm" hint="Chọn từ 1 đến 4 ảnh. Ảnh đầu tiên là ảnh bìa." library={library} chosen={['gio-may', 'non-la']} most={4} text={picker} />
        <PhotoPicker name="wrong" label="Ảnh sản phẩm" hint="Chọn từ 1 đến 4 ảnh." error="Hãy chọn từ 1 đến 4 ảnh trong thư viện." library={library} chosen={[]} most={4} text={picker} />
      </Specimen>
    </Section>
  )
}
