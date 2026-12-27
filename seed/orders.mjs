const path = ['pending', 'confirmed', 'shipping', 'delivered']
const hoursToReach = [0, 3, 20, 50]
const hoursToRate = 58
const freeShippingFrom = 99_000
const shippingVnd = 15_000

/** The product whose newest delivered line is left without a rating, so that the demo buyer of a new sandbox has something to rate at once. */
export const leftToRate = 'ca-phe-robusta-rang-moc-500-g'

const said = {
  5: [
    'Đúng như ảnh, đóng gói rất cẩn thận. Sẽ ghé lại gian hàng.',
    'Hàng đẹp hơn mình nghĩ, giao nhanh.',
    '',
    'Chất lượng tốt so với giá, chủ gian hàng trả lời nhiệt tình.',
    'Lần thứ hai mua ở đây, vẫn ưng như lần đầu.',
    'Gói hàng chắc chắn, có kèm thiệp cảm ơn viết tay.',
  ],
  4: [
    'Hàng tốt, giao chậm hơn hẹn một ngày.',
    'Ổn trong tầm giá. Hộp ngoài hơi móp nhưng bên trong không sao.',
    '',
    'Đúng mô tả, màu thực tế đậm hơn ảnh một chút.',
    'Hài lòng, chỉ mong gian hàng có thêm lựa chọn.',
  ],
}

/** Orders of the demo seller's shop that are still on their way, one in each state a seller acts on, and one the seller cancelled. */
const underWay = [
  { number: 101, buyer: 'vuon@chomay.example', product: 'gio-may-dan-co-quai', quantity: 1, status: 'pending', placed: 5 },
  { number: 102, buyer: 'moc@chomay.example', product: 'cuon-soi-cotton-kim-moc', quantity: 2, status: 'pending', placed: 9 },
  { number: 103, buyer: 'giay@chomay.example', product: 'hu-sanh-muoi-dua-5-lit', quantity: 1, status: 'confirmed', placed: 30 },
  { number: 104, buyer: 'mua@chomay.example', product: 'am-rot-dong-voi-co-ngong', quantity: 1, status: 'shipping', placed: 52 },
  { number: 105, buyer: 'tiem@chomay.example', product: 'hop-tron-son-mai-do', quantity: 1, status: 'cancelled', placed: 70, reason: 'Chiếc hộp cuối cùng bị xước nắp khi kiểm hàng. Gian hàng xin lỗi bạn.' },
]

const shared = (whole, parts) => Array.from({ length: parts }, (_, part) => Math.floor(whole / parts) + (part < whole % parts ? 1 : 0))

function delivered(list, shops, buyers) {
  const lines = []
  for (const shop of shops) {
    const able = buyers.filter((buyer) => buyer.id !== shop.owner_id)
    const rated = list.filter((product) => product.shop === shop.slug && product.rating_count > 0).toSorted((a, b) => a.id - b.id)
    rated.forEach((product, nth) => {
      const count = product.rating_count + (product.slug === leftToRate ? 1 : 0)
      const [ratings, units] = [shared(product.rating_sum, product.rating_count), shared(product.sold_count, count)]
      for (let line = 0; line < count; line++) lines.push({ shop, buyer: able[(nth + line) % able.length], product, quantity: units[line], rating: ratings[line], turn: line })
    })
  }
  const orders = Map.groupBy(lines, (line) => `${line.shop.id} ${line.buyer.id}`)
  return [...orders.values()].map((held, nth) => ({ number: held[0].shop.number * 10 + held[0].buyer.number, shop: held[0].shop, buyer: held[0].buyer, status: 'delivered', placed: 600 - 20 * nth, lines: held }))
}

/**
 * The history a new sandbox starts with: a delivered line for every rating a seeded product carries, in quantities that add up to its units sold,
 * so that `rating_sum`, `rating_count` and `sold_count` of the template are exactly what these rows add up to; and a few orders of the demo seller's shop still under way.
 * Every order is paid in cash, so no wallet moves. Nobody buys from their own shop, and every time is before the newest product's.
 */
export function historyOf({ list, shops, users, addresses, key, hoursBefore }) {
  const people = users.map((user, at) => ({ ...user, number: at + 1 }))
  const stalls = shops.map((shop, at) => ({ ...shop, number: at + 1 }))
  const buyers = people.filter((user) => user.role !== 'admin')
  const sentTo = (buyer) => {
    const saved = addresses.find((address) => address.user_id === buyer.id)
    const own = stalls.find((shop) => shop.owner_id === buyer.id)
    return saved
      ? { recipient: saved.recipient, phone: saved.phone, address_line: saved.line, province: saved.province }
      : { recipient: buyer.display_name, phone: `0123 456 7${buyer.number}0`, address_line: `${10 + buyer.number} đường ${own.name}`, province: own.province }
  }
  const waiting = underWay.flatMap(({ buyer, product, quantity, ...order }) => {
    const [found, by] = [list.find((each) => each.slug === product), people.find((user) => user.email === buyer)]
    const shop = stalls.find((each) => each.slug === found?.shop)
    return found && by && shop ? [{ ...order, shop, buyer: by, lines: [{ product: found, quantity }] }] : []
  })
  const history = { checkouts: [], orders: [], order_items: [], order_events: [], reviews: [] }
  for (const order of [...delivered(list, stalls, buyers), ...waiting]) {
    const [checkout, placed] = [key(9, order.number), key(10, order.number)]
    const lines = order.lines.map((line) => ({ ...line, unit: line.product.deal_price_vnd ?? line.product.price_vnd }))
    const subtotal = lines.reduce((sum, line) => sum + line.unit * line.quantity, 0)
    const shipping = subtotal >= freeShippingFrom ? 0 : shippingVnd
    const sums = { subtotal_vnd: subtotal, discount_vnd: 0, shipping_vnd: shipping, total_vnd: subtotal + shipping }
    const created_at = hoursBefore(order.placed)
    history.checkouts.push({ ...checkout, buyer_id: order.buyer.id, idempotency_key: key(14, order.number).id, payment_method: 'cod', voucher_id: null, ...sums, created_at })
    history.orders.push({ ...placed, checkout_id: checkout.id, shop_id: order.shop.id, status: order.status, payment_status: order.status === 'delivered' ? 'paid' : 'unpaid', ...sums, ...sentTo(order.buyer), cancel_reason: order.reason ?? null, created_at })
    const reached = order.status === 'cancelled' ? ['pending', 'cancelled'] : path.slice(0, path.indexOf(order.status) + 1)
    reached.forEach((status, step) => {
      const by = step === 0 ? { actor_id: order.buyer.id, actor_role: 'buyer' } : { actor_id: order.shop.owner_id, actor_role: 'seller' }
      history.order_events.push({ ...key(12, order.number * 10 + step), order_id: placed.id, from_status: reached[step - 1] ?? null, to_status: status, ...by, note: null, at: hoursBefore(order.placed - hoursToReach[step]) })
    })
    for (const line of lines) {
      const item = key(11, order.number * 100 + line.product.id)
      history.order_items.push({ ...item, order_id: placed.id, product_id: key(4, line.product.id).id, title: line.product.title, title_en: line.product.title_en, unit_price_vnd: line.unit, quantity: line.quantity, line_total_vnd: line.unit * line.quantity })
      if (!line.rating) continue
      const words = said[line.rating] ?? ['']
      history.reviews.push({ ...key(13, order.number * 100 + line.product.id), order_item_id: item.id, product_id: key(4, line.product.id).id, author_id: order.buyer.id, rating: line.rating, body: words[(line.product.id + line.turn) % words.length], status: 'visible', created_at: hoursBefore(order.placed - hoursToRate) })
    }
  }
  return history
}
