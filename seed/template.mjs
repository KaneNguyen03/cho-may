import { fold } from '../src/domain/fold.mjs'
import { historyOf } from './orders.mjs'
import { products } from './products.mjs'

export const templateId = '00000000-0000-4000-8000-000000000000'

export const walletVnd = 2_000_000

const seededAt = Date.parse('2026-12-01T00:00:00Z')
const hoursBefore = (hours) => new Date(seededAt - hours * 3_600_000).toISOString()

const key = (table, number) => ({
  sandbox_id: templateId,
  id: `00000000-0000-4000-8000-${String(table).padStart(4, '0')}${String(number).padStart(8, '0')}`,
})

const users = [
  { id: 1, email: 'mua@chomay.example', display_name: 'Người mua thử', role: 'buyer', is_demo: true },
  { id: 2, email: 'ban@chomay.example', display_name: 'Người bán thử', role: 'seller', is_demo: true },
  { id: 3, email: 'quantri@chomay.example', display_name: 'Quản trị thử', role: 'admin', is_demo: true },
  { id: 4, email: 'vuon@chomay.example', display_name: 'Chủ vườn Cao Nguyên', role: 'seller', is_demo: false },
  { id: 5, email: 'tiem@chomay.example', display_name: 'Chủ tiệm Phố Nhỏ', role: 'seller', is_demo: false },
  { id: 6, email: 'cay@chomay.example', display_name: 'Chủ vườn Sân Thượng', role: 'seller', is_demo: false },
  { id: 7, email: 'moc@chomay.example', display_name: 'Chủ tiệm Hương Mộc', role: 'seller', is_demo: false },
  { id: 8, email: 'giay@chomay.example', display_name: 'Chủ tiệm Giấy Mực', role: 'seller', is_demo: false },
].map(({ id, ...user }) => ({
  ...key(1, id),
  ...user,
  wallet_vnd: user.is_demo && user.role !== 'admin' ? walletVnd : 0,
  created_at: hoursBefore(720),
}))

const shoppers = users.filter((user) => user.wallet_vnd > 0)

const homes = {
  buyer: { line: '12 ngõ Chợ Mây, phường Hoàn Kiếm', province: 'Hà Nội' },
  seller: { line: '48 đường Mây Tre, phường Hải Châu', province: 'Đà Nẵng' },
}

const addresses = shoppers.map((user, index) => ({
  ...key(6, index + 1),
  user_id: user.id,
  recipient: user.display_name,
  phone: `0123 456 78${index}`,
  ...homes[user.role],
}))

const walletEntries = shoppers.map((user, index) => ({
  ...key(7, index + 1),
  user_id: user.id,
  amount_vnd: user.wallet_vnd,
  reason: 'seed',
  created_at: user.created_at,
}))

const audited = [
  { hours: 400, action: 'user_suspended', user: 8, detail: 'Ảnh sản phẩm thiếu nguồn và giấy phép, chờ chủ tiệm bổ sung.' },
  { hours: 376, action: 'user_reactivated', user: 8, detail: null },
  { hours: 150, action: 'user_suspended', user: 6, detail: 'Đăng trùng một sản phẩm nhiều lần trong một ngày.' },
  { hours: 102, action: 'user_reactivated', user: 6, detail: null },
].map(({ hours, user, ...entry }, index) => ({
  ...key(15, index + 1),
  actor_id: key(1, 3).id,
  ...entry,
  target_type: 'user',
  target_id: key(1, user).id,
  at: hoursBefore(hours),
}))

const daysFrom = (days) => new Date(seededAt + days * 86_400_000).toISOString()
const open = { starts_at: daysFrom(-30), ends_at: daysFrom(3_650), usage_limit: 1_000, used_count: 0 }

const vouchers = [
  { code: 'MAY10', kind: 'percent', value: 10, max_discount_vnd: 30_000, min_spend_vnd: 100_000, ...open },
  { code: 'GIAM20K', kind: 'fixed', value: 20_000, max_discount_vnd: null, min_spend_vnd: 150_000, ...open },
  { code: 'TET7', kind: 'percent', value: 7, max_discount_vnd: null, min_spend_vnd: 0, ...open },
  { code: 'HETHAN', kind: 'percent', value: 10, max_discount_vnd: 30_000, min_spend_vnd: 100_000, ...open, starts_at: daysFrom(-60), ends_at: daysFrom(-30) },
  { code: 'HETLUOT', kind: 'percent', value: 10, max_discount_vnd: 30_000, min_spend_vnd: 100_000, ...open, usage_limit: 100, used_count: 100 },
].map((voucher, index) => ({ ...key(8, index + 1), ...voucher, active: true }))

const shops = [
  {
    id: 1,
    owner: 2,
    name: 'Mây Tre Lá',
    slug: 'may-tre-la',
    picture: 'gio-may',
    description: 'Đồ đan lát, gốm sứ và vật dụng trong nhà làm thủ công, gom từ các làng nghề miền Bắc.',
    description_en: 'Wickerwork, pottery and handmade things for the home, gathered from craft villages in the north.',
    province: 'Hà Nội',
  },
  {
    id: 2,
    owner: 4,
    name: 'Vườn Cao Nguyên',
    slug: 'vuon-cao-nguyen',
    picture: 'ca-phe-hat',
    description: 'Nông sản và đặc sản đóng gói tại vườn: cà phê, tiêu, mật ong và trái cây theo mùa.',
    description_en: 'Produce and regional food packed at the farm: coffee, pepper, honey and fruit in season.',
    province: 'Lâm Đồng',
  },
  {
    id: 3,
    owner: 5,
    name: 'Tiệm Phố Nhỏ',
    slug: 'tiem-pho-nho',
    picture: 'tui-da',
    description: 'Đồ da, phụ kiện và vài món đồ dùng hằng ngày cho người ở phố.',
    description_en: 'Leather goods, accessories and a few everyday things for people who live in town.',
    province: 'TP. Hồ Chí Minh',
  },
  {
    id: 4,
    owner: 6,
    name: 'Góc Cây Sân Thượng',
    slug: 'goc-cay-san-thuong',
    picture: 'sen-da',
    description: 'Cây để bàn, sen đá và cây lá trong nhà, ươm trên sân thượng và đóng thùng kỹ trước khi gửi.',
    description_en: 'Desk plants, succulents and leafy houseplants, raised on a rooftop and boxed with care before they ship.',
    province: 'Cần Thơ',
  },
  {
    id: 5,
    owner: 7,
    name: 'Hương Mộc',
    slug: 'huong-moc',
    picture: 'xa-phong',
    description: 'Xà phòng, tinh dầu và đồ chăm sóc cơ thể từ thảo mộc, làm theo mẻ nhỏ.',
    description_en: 'Soap, essential oils and body care made from herbs, in small batches.',
    province: 'Huế',
  },
  {
    id: 6,
    owner: 8,
    name: 'Tiệm Giấy Mực',
    slug: 'tiem-giay-muc',
    picture: 'but-may',
    description: 'Sổ tay, bút, mực và giấy cho người còn thích viết tay.',
    description_en: 'Notebooks, pens, ink and paper for people who still like to write by hand.',
    province: 'Đà Nẵng',
  },
].map(({ id, owner, ...shop }) => ({
  ...key(2, id),
  owner_id: key(1, owner).id,
  ...shop,
  status: 'active',
  created_at: hoursBefore(700),
}))

const categories = [
  { id: 1, slug: 'thoi-trang', name_vi: 'Thời trang', name_en: 'Fashion' },
  { id: 2, slug: 'nha-cua', name_vi: 'Nhà cửa', name_en: 'Home' },
  { id: 3, slug: 'dac-san', name_vi: 'Đặc sản', name_en: 'Regional food' },
  { id: 4, slug: 'dien-tu', name_vi: 'Điện tử', name_en: 'Electronics' },
  { id: 5, slug: 'lam-dep', name_vi: 'Làm đẹp', name_en: 'Beauty' },
  { id: 6, slug: 'thu-cong', name_vi: 'Thủ công', name_en: 'Handicraft' },
  { id: 7, slug: 'van-phong-pham', name_vi: 'Văn phòng phẩm', name_en: 'Stationery' },
  { id: 8, slug: 'cay-canh', name_vi: 'Cây cảnh', name_en: 'Plants' },
].map(({ id, ...category }, position) => ({ ...key(3, id), ...category, position }))

const bySlug = (list, slug) => list.find((row) => row.slug === slug)?.id

export function templateOf(list = products) {
  const listed = list.map(({ id, photo, alt, shop, category, ...product }, newestFirst) => ({
    product: {
      ...key(4, id),
      shop_id: bySlug(shops, shop),
      category_id: bySlug(categories, category),
      deal_price_vnd: null,
      ...product,
      title_folded: fold(`${product.title} ${product.title_en}`),
      status: 'active',
      created_at: hoursBefore(newestFirst),
    },
    image: {
      ...key(5, id),
      product_id: key(4, id).id,
      position: 0,
      kind: 'library',
      path: photo,
      width: 800,
      height: 800,
      alt,
    },
  }))
  return {
    sandboxes: [{ id: templateId, is_template: true, created_at: hoursBefore(720), expires_at: null }],
    users,
    shops,
    categories,
    products: listed.map(({ product }) => product),
    product_images: listed.map(({ image }) => image),
    addresses,
    wallet_entries: walletEntries,
    vouchers,
    ...historyOf({ list, shops, users, addresses, key, hoursBefore }),
    audit_log: audited,
  }
}

export const template = templateOf()
