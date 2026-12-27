import { Button, ButtonLink } from '../../ui/Button'
import { Checkbox, Radio } from '../../ui/Choice'
import { Field, Select, TextArea } from '../../ui/Field'
import { QuantityStepper } from '../../ui/QuantityStepper'
import { Upload } from '../../ui/Upload'
import { Section, Specimen } from './Specimen'

const stepper = { quantity: 'Số lượng', decrease: 'Bớt một', increase: 'Thêm một' }
const fields = 'grid gap-5 sm:grid-cols-2 lg:grid-cols-4'
const stack = 'flex flex-col items-start gap-1'
const upload = { label: 'Tải ảnh của bạn lên', sending: 'Đang tải ảnh lên…', accept: 'image/jpeg,image/png,image/webp', hint: 'Ảnh JPEG, PNG hoặc WebP. Chỉ bạn thấy ảnh này, trong bản demo của bạn. Còn 6 lượt tải.' }
const provinces = ['Hà Nội', 'Đà Nẵng', 'TP. Hồ Chí Minh'].map((name) => <option key={name}>{name}</option>)

export function Controls() {
  return (
    <>
      <Section title="Nút bấm">
        <Specimen name="Chính: thường, khóa, đang chờ, dạng liên kết">
          <Button>Thêm vào giỏ</Button>
          <Button disabled>Hết hàng</Button>
          <Button pending>Đang thêm…</Button>
          <ButtonLink href="/styleguide">Dạo chợ ngay</ButtonLink>
        </Specimen>
        <Specimen name="Phụ: thường, khóa, đang chờ, dạng liên kết">
          <Button variant="quiet">Mở gian hàng</Button>
          <Button variant="quiet" disabled>
            Mở gian hàng
          </Button>
          <Button variant="quiet" pending>
            Đang mở…
          </Button>
          <ButtonLink variant="quiet" href="/styleguide">
            Xem tất cả
          </ButtonLink>
        </Specimen>
        <Specimen name="Nguy hiểm: thường, khóa, đang chờ">
          <Button variant="danger">Hủy đơn</Button>
          <Button variant="danger" disabled>
            Hủy đơn
          </Button>
          <Button variant="danger" pending>
            Đang hủy…
          </Button>
        </Specimen>
      </Section>
      <Section title="Biểu mẫu">
        <Specimen name="Ô nhập: trống, có gợi ý, báo lỗi kèm gợi ý, khóa" className={fields}>
          <Field label="Họ và tên" name="name" placeholder="Nguyễn Văn An" autoComplete="name" />
          <Field
            label="Số điện thoại"
            name="phone"
            type="tel"
            defaultValue="0900 000 000"
            hint="Người giao hàng sẽ gọi số này."
          />
          <Field
            label="Email"
            name="email"
            type="email"
            defaultValue="an@"
            error="Email chưa đúng, ví dụ an@example.com."
            hint="Dùng để đăng nhập."
          />
          <Field label="Mã gian hàng" name="shop" defaultValue="may-tre-la" disabled />
        </Specimen>
        <Specimen name="Ô nhập nhiều dòng: có gợi ý, báo lỗi" className={fields}>
          <TextArea label="Lời giới thiệu" name="about" rows={4} defaultValue="Đồ đan lát, gốm sứ và vật dụng trong nhà làm thủ công." hint="Tối đa 300 ký tự, viết thành một đoạn." />
          <TextArea label="Mô tả" name="description" rows={4} error="Hãy nhập mô tả, tối đa 500 ký tự." />
        </Specimen>
        <Specimen name="Ô chọn: thường, báo lỗi, khóa" className={fields}>
          <Select label="Tỉnh, thành phố" name="province" defaultValue="Đà Nẵng">
            {provinces}
          </Select>
          <Select label="Nơi nhận hàng" name="deliver" defaultValue="" error="Hãy chọn một tỉnh, thành phố.">
            <option value="" disabled>
              Chọn nơi nhận
            </option>
            {provinces}
          </Select>
          <Select label="Quận, huyện" name="district" disabled>
            <option>Chọn tỉnh trước</option>
          </Select>
        </Specimen>
        <Specimen name="Hộp kiểm: trống, đã chọn, khóa" className={stack}>
          <Checkbox label="Lưu địa chỉ này cho lần sau" name="save" />
          <Checkbox label="Chỉ hiện hàng đang giảm giá" name="deals" defaultChecked />
          <Checkbox label="Giao trong ngày (đã hết lượt)" name="sameDay" disabled />
          <Checkbox label="Người bán đã xác minh" name="verified" defaultChecked disabled />
        </Specimen>
        <Specimen name="Nút chọn một: đã chọn, trống, khóa" className={stack}>
          <Radio label="Thanh toán khi nhận hàng" name="pay" value="cod" defaultChecked />
          <Radio label="Ví demo" name="pay" value="wallet" />
          <Radio label="Chuyển khoản (chưa hỗ trợ)" name="pay" value="bank" disabled />
        </Specimen>
        <Specimen name="Tải ảnh lên: chờ, đang gửi, bị từ chối, đã xong, khóa" className={fields}>
          <Upload {...upload} state={{ is: 'idle' }} />
          <Upload {...upload} state={{ is: 'sending' }} />
          <Upload {...upload} state={{ is: 'refused', said: 'Không đọc được tệp này. Hãy chọn ảnh JPEG, PNG hoặc WebP.' }} />
          <Upload {...upload} state={{ is: 'done', said: 'Đã tải ảnh lên và thêm vào sản phẩm.' }} hint="Ảnh JPEG, PNG hoặc WebP. Chỉ bạn thấy ảnh này, trong bản demo của bạn. Còn 5 lượt tải." />
          <Upload {...upload} state={{ is: 'idle' }} locked hint="Bản demo này đã dùng hết 6 lượt tải ảnh. Bạn vẫn chọn được ảnh từ thư viện." />
        </Specimen>
        <Specimen name="Số lượng: ở mức thấp nhất, ở giữa, chạm trần, khóa">
          <QuantityStepper labels={stepper} max={10} />
          <QuantityStepper labels={stepper} max={10} defaultValue={3} />
          <QuantityStepper labels={stepper} max={5} defaultValue={5} />
          <QuantityStepper labels={stepper} max={10} defaultValue={2} disabled />
        </Specimen>
      </Section>
    </>
  )
}
