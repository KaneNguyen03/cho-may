import { Alert } from '../../ui/Alert'
import { Badge } from '../../ui/Badge'
import { ButtonLink } from '../../ui/Button'
import { EmptyState } from '../../ui/EmptyState'
import { Price } from '../../ui/Price'
import { Skeleton } from '../../ui/Skeleton'
import { Stars } from '../../ui/Stars'
import { Section, Specimen } from './Specimen'

export function Details() {
  return (
    <Section title="Giá, nhãn và sao">
      <Specimen name="Giá: thường, đang giảm kèm giá gốc, viết theo tiếng Anh" className="flex flex-wrap items-start gap-x-10 gap-y-4">
        <Price locale="vi" vnd={95000} />
        <Price locale="vi" vnd={79000} was={{ vnd: 120000, label: 'Giá gốc' }} />
        <Price locale="vi" vnd={1890000} />
        <Price locale="en" vnd={1890000} />
      </Specimen>
      <Specimen name="Nhãn: giảm giá, trung tính, số đếm">
        <Badge>−34%</Badge>
        <Badge tone="wash">Chờ duyệt</Badge>
        <Badge count>3</Badge>
        <Badge count>12</Badge>
      </Specimen>
      <Specimen name="Sao đánh giá: sao đặc và sao rỗng, và một sao kèm điểm">
        <Stars value={5} label="5 trên 5 sao" />
        <Stars value={4.2} label="4,2 trên 5 sao">
          4,2 (128)
        </Stars>
        <Stars value={0} label="Chưa có đánh giá" />
        <Stars label="4,9 trên 5 sao">
          4,9
        </Stars>
      </Specimen>
    </Section>
  )
}

export function Feedback() {
  return (
    <Section title="Trạng thái">
      <Specimen name="Trang trống" className="">
        <EmptyState title="Giỏ hàng đang trống" action={<ButtonLink href="/styleguide">Dạo chợ ngay</ButtonLink>}>
          Dạo một vòng chợ và chọn món bạn ưng.
        </EmptyState>
      </Specimen>
      <Specimen name="Thông báo: tin thường, báo lỗi" className="grid items-start gap-4 lg:grid-cols-2">
        <Alert title="Đã lưu địa chỉ">Đơn sau sẽ giao về địa chỉ này.</Alert>
        <Alert tone="error" title="Chưa đặt được hàng">
          Ví demo không đủ tiền. Bạn có thể chọn thanh toán khi nhận hàng.
        </Alert>
        <Alert>Bản demo tự xóa sau 24 giờ.</Alert>
      </Specimen>
      <Specimen name="Khung chờ tải" className="grid max-w-md gap-2">
        <Skeleton className="h-6 w-3/5" />
        <Skeleton className="h-4" />
        <Skeleton className="h-4 w-4/5" />
      </Specimen>
    </Section>
  )
}
