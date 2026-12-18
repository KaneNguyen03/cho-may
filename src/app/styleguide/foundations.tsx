import { Section, Specimen } from './Specimen'

const colours = [
  ['paper', 'bg-paper', 'Nền trang'],
  ['card', 'bg-card', 'Bề mặt nổi, ô nhập, chân trang'],
  ['wash', 'bg-wash', 'Dòng được chọn, khung chờ tải'],
  ['ink', 'bg-ink', 'Chữ'],
  ['muted', 'bg-muted', 'Chữ phụ'],
  ['line', 'bg-line', 'Đường kẻ mảnh'],
  ['pine', 'bg-pine', 'Hành động chính, liên kết, chữ hiệu'],
  ['on-pine', 'bg-on-pine', 'Chữ trên nền thông'],
  ['ochre', 'bg-ochre', 'Nhãn giảm giá, số đếm'],
  ['brick', 'bg-brick', 'Lỗi, việc không hoàn tác được'],
]

const sizes = [
  ['text-xs', 12],
  ['text-sm', 13],
  ['text-md', 15],
  ['text-base', 16],
  ['text-lg', 17],
  ['font-serif text-xl/display font-medium', 20],
  ['font-serif text-2xl/display font-semibold', 24],
  ['font-serif text-3xl/display font-semibold', 30],
  ['font-serif text-4xl/display font-semibold', 40],
  ['font-serif text-5xl/display font-semibold', 68],
] as const

export function Foundations() {
  return (
    <Section title="Nền tảng">
      <Specimen name="Mười màu" className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        {colours.map(([name, swatch, use]) => (
          <div key={name}>
            <span className={`block h-16 rounded-md border border-line ${swatch}`} />
            <p className="pt-2 font-medium">{name}</p>
            <p className="text-sm text-muted">{use}</p>
          </div>
        ))}
      </Specimen>
      <Specimen name="Mười cỡ chữ: Be Vietnam Pro cho chữ thường, Fraunces cho tiêu đề" className="grid gap-3">
        {sizes.map(([style, px]) => (
          <p key={px} className="flex items-baseline gap-4">
            <span className="w-6 shrink-0 text-xs text-muted">{px}</span>
            <span className={style}>{px < 20 ? 'Hàng về tận ngõ, gói ghém và gửi đi trong ngày' : 'Chợ họp trên mây'}</span>
          </p>
        ))}
      </Specimen>
    </Section>
  )
}
