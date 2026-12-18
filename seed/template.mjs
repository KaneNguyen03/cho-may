import { products } from './products.mjs'

export const templateId = '00000000-0000-4000-8000-000000000000'

const seededAt = Date.parse('2026-12-01T00:00:00Z')
const hoursBefore = (hours) => new Date(seededAt - hours * 3_600_000).toISOString()

const key = (table, index) => ({
  sandbox_id: templateId,
  id: `00000000-0000-4000-8000-${String(table).padStart(4, '0')}${String(index + 1).padStart(8, '0')}`,
})

const users = [
  { email: 'mua@chomay.example', display_name: 'Người mua thử', role: 'buyer', is_demo: true },
  { email: 'ban@chomay.example', display_name: 'Người bán thử', role: 'seller', is_demo: true },
  { email: 'quantri@chomay.example', display_name: 'Quản trị thử', role: 'admin', is_demo: true },
  { email: 'vuon@chomay.example', display_name: 'Chủ vườn Cao Nguyên', role: 'seller', is_demo: false },
  { email: 'tiem@chomay.example', display_name: 'Chủ tiệm Phố Nhỏ', role: 'seller', is_demo: false },
].map((user, index) => ({ ...key(1, index), ...user, created_at: hoursBefore(720) }))

const shops = [
  {
    owner_id: users[1].id,
    name: 'Mây Tre Lá',
    slug: 'may-tre-la',
    description: 'Đồ đan lát, gốm sứ và vật dụng trong nhà làm thủ công, gom từ các làng nghề miền Bắc.',
    province: 'Hà Nội',
  },
  {
    owner_id: users[3].id,
    name: 'Vườn Cao Nguyên',
    slug: 'vuon-cao-nguyen',
    description: 'Nông sản và đặc sản đóng gói tại vườn: cà phê, tiêu, mật ong và trái cây theo mùa.',
    province: 'Lâm Đồng',
  },
  {
    owner_id: users[4].id,
    name: 'Tiệm Phố Nhỏ',
    slug: 'tiem-pho-nho',
    description: 'Đồ da, phụ kiện và vài món đồ dùng hằng ngày cho người ở phố.',
    province: 'TP. Hồ Chí Minh',
  },
].map((shop, index) => ({ ...key(2, index), ...shop, status: 'active', created_at: hoursBefore(700) }))

const categories = [
  ['thoi-trang', 'Thời trang', 'Fashion'],
  ['nha-cua', 'Nhà cửa', 'Home'],
  ['dac-san', 'Đặc sản', 'Regional food'],
  ['dien-tu', 'Điện tử', 'Electronics'],
  ['lam-dep', 'Làm đẹp', 'Beauty'],
  ['thu-cong', 'Thủ công', 'Handicraft'],
  ['van-phong-pham', 'Văn phòng phẩm', 'Stationery'],
  ['cay-canh', 'Cây cảnh', 'Plants'],
].map(([slug, name_vi, name_en], position) => ({ ...key(3, position), slug, name_vi, name_en, position }))

const bySlug = (list, slug) => list.find((row) => row.slug === slug)?.id

const listed = products.map(({ photo, alt, shop, category, ...product }, index) => ({
  product: {
    ...key(4, index),
    shop_id: bySlug(shops, shop),
    category_id: bySlug(categories, category),
    deal_price_vnd: null,
    ...product,
    status: 'active',
    created_at: hoursBefore(index),
  },
  image: {
    ...key(5, index),
    product_id: key(4, index).id,
    position: 0,
    kind: 'library',
    path: photo,
    width: 600,
    height: 600,
    alt,
  },
}))

export const template = {
  sandboxes: [{ id: templateId, is_template: true, created_at: hoursBefore(720), expires_at: null }],
  users,
  shops,
  categories,
  products: listed.map(({ product }) => product),
  product_images: listed.map(({ image }) => image),
}
