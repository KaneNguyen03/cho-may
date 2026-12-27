import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

export const userRole = pgEnum('user_role', ['buyer', 'seller', 'admin'])
export const userStatus = pgEnum('user_status', ['active', 'suspended'])
export const shopStatus = pgEnum('shop_status', ['pending', 'active', 'rejected', 'suspended'])
export const productStatus = pgEnum('product_status', ['draft', 'pending', 'active', 'rejected', 'hidden'])
export const imageKind = pgEnum('image_kind', ['library', 'upload'])
export const orderStatus = pgEnum('order_status', ['pending', 'confirmed', 'shipping', 'delivered', 'cancelled'])
export const paymentMethod = pgEnum('payment_method', ['cod', 'wallet'])
export const paymentStatus = pgEnum('payment_status', ['unpaid', 'paid', 'refunded'])
export const walletReason = pgEnum('wallet_reason', ['seed', 'payment', 'refund'])
export const voucherKind = pgEnum('voucher_kind', ['percent', 'fixed'])
export const reviewStatus = pgEnum('review_status', ['visible', 'hidden'])
export const auditAction = pgEnum('audit_action', [
  'user_suspended',
  'user_reactivated',
  'product_approved',
  'product_rejected',
  'product_taken_down',
  'shop_approved',
  'shop_rejected',
  'shop_suspended',
  'shop_reactivated',
  'review_hidden',
  'category_created',
  'category_renamed',
  'category_moved',
  'category_deleted',
  'voucher_created',
  'voucher_disabled',
  'order_cancelled',
])
export const auditTarget = pgEnum('audit_target', ['user', 'product', 'shop', 'review', 'category', 'voucher', 'order'])

const moment = (name: string) => timestamp(name, { withTimezone: true })
const createdAt = () => moment('created_at').notNull().defaultNow()

const inSandbox = () => ({
  sandboxId: uuid('sandbox_id')
    .notNull()
    .references(() => sandboxes.id, { onDelete: 'cascade' }),
  id: uuid('id').notNull().defaultRandom(),
})

export const sandboxes = pgTable(
  'sandboxes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    isTemplate: boolean('is_template').notNull().default(false),
    createdAt: createdAt(),
    expiresAt: moment('expires_at'),
    ipHash: text('ip_hash'),
  },
  (table) => [
    uniqueIndex('sandboxes_one_template').on(table.isTemplate).where(sql`${table.isTemplate}`),
    check('sandboxes_only_the_template_never_expires', sql`${table.isTemplate} = (${table.expiresAt} is null)`),
  ],
)

export const rateLimits = pgTable(
  'rate_limits',
  {
    key: text('key').notNull(),
    windowStart: moment('window_start').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
)

export const users = pgTable(
  'users',
  {
    ...inSandbox(),
    email: text('email').notNull(),
    passwordHash: text('password_hash'),
    displayName: text('display_name').notNull(),
    role: userRole('role').notNull(),
    status: userStatus('status').notNull().default('active'),
    isDemo: boolean('is_demo').notNull().default(false),
    walletVnd: integer('wallet_vnd').notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    uniqueIndex('users_email_per_sandbox').on(table.sandboxId, sql`lower(${table.email})`),
    check('users_wallet_not_negative', sql`${table.walletVnd} >= 0`),
  ],
)

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    sandboxId: uuid('sandbox_id')
      .notNull()
      .references(() => sandboxes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id'),
    expiresAt: moment('expires_at').notNull(),
  },
  (table) => [
    index('sessions_of_a_sandbox').on(table.sandboxId),
    foreignKey({
      name: 'sessions_user',
      columns: [table.sandboxId, table.userId],
      foreignColumns: [users.sandboxId, users.id],
    }).onDelete('cascade'),
  ],
)

export const shops = pgTable(
  'shops',
  {
    ...inSandbox(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    description: text('description').notNull(),
    descriptionEn: text('description_en'),
    province: text('province').notNull(),
    picture: text('picture'),
    status: shopStatus('status').notNull().default('pending'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('shops_one_per_owner').on(table.sandboxId, table.ownerId),
    unique('shops_slug_per_sandbox').on(table.sandboxId, table.slug),
    foreignKey({
      name: 'shops_owner',
      columns: [table.sandboxId, table.ownerId],
      foreignColumns: [users.sandboxId, users.id],
    }).onDelete('restrict'),
  ],
)

export const categories = pgTable(
  'categories',
  {
    ...inSandbox(),
    slug: text('slug').notNull(),
    nameVi: text('name_vi').notNull(),
    nameEn: text('name_en').notNull(),
    position: integer('position').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('categories_slug_per_sandbox').on(table.sandboxId, table.slug),
  ],
)

export const products = pgTable(
  'products',
  {
    ...inSandbox(),
    shopId: uuid('shop_id').notNull(),
    categoryId: uuid('category_id').notNull(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    titleEn: text('title_en'),
    descriptionEn: text('description_en'),
    titleFolded: text('title_folded').notNull(),
    priceVnd: integer('price_vnd').notNull(),
    dealPriceVnd: integer('deal_price_vnd'),
    stock: integer('stock').notNull(),
    status: productStatus('status').notNull().default('draft'),
    rejectionReason: text('rejection_reason'),
    ratingSum: integer('rating_sum').notNull().default(0),
    ratingCount: integer('rating_count').notNull().default(0),
    soldCount: integer('sold_count').notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('products_slug_per_sandbox').on(table.sandboxId, table.slug),
    foreignKey({
      name: 'products_shop',
      columns: [table.sandboxId, table.shopId],
      foreignColumns: [shops.sandboxId, shops.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'products_category',
      columns: [table.sandboxId, table.categoryId],
      foreignColumns: [categories.sandboxId, categories.id],
    }).onDelete('restrict'),
    check('products_price_positive', sql`${table.priceVnd} > 0`),
    check(
      'products_deal_below_price',
      sql`${table.dealPriceVnd} > 0 and ${table.dealPriceVnd} < ${table.priceVnd}`,
    ),
    check('products_stock_not_negative', sql`${table.stock} >= 0`),
    check('products_stock_within_its_bound', sql`${table.stock} <= 9999`),
    check('products_rejection_reason_within_its_bound', sql`char_length(${table.rejectionReason}) <= 200`),
  ],
)

export const productImages = pgTable(
  'product_images',
  {
    ...inSandbox(),
    productId: uuid('product_id').notNull(),
    position: integer('position').notNull(),
    kind: imageKind('kind').notNull(),
    path: text('path').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    alt: text('alt').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('product_images_position').on(table.sandboxId, table.productId, table.position),
    foreignKey({
      name: 'product_images_product',
      columns: [table.sandboxId, table.productId],
      foreignColumns: [products.sandboxId, products.id],
    }).onDelete('cascade'),
    check('product_images_at_most_four', sql`${table.position} between 0 and 3`),
  ],
)

export const cartItems = pgTable(
  'cart_items',
  {
    sandboxId: uuid('sandbox_id')
      .notNull()
      .references(() => sandboxes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull(),
    productId: uuid('product_id').notNull(),
    quantity: integer('quantity').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.userId, table.productId] }),
    foreignKey({
      name: 'cart_items_user',
      columns: [table.sandboxId, table.userId],
      foreignColumns: [users.sandboxId, users.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'cart_items_product',
      columns: [table.sandboxId, table.productId],
      foreignColumns: [products.sandboxId, products.id],
    }).onDelete('cascade'),
    check('cart_items_quantity_one_to_ten', sql`${table.quantity} between 1 and 10`),
  ],
)

const totals = () => ({
  subtotalVnd: integer('subtotal_vnd').notNull(),
  discountVnd: integer('discount_vnd').notNull(),
  shippingVnd: integer('shipping_vnd').notNull(),
  totalVnd: integer('total_vnd').notNull(),
})
type Totals = { [Part in keyof ReturnType<typeof totals>]: AnyPgColumn }
const totalAddsUp = (table: Totals) => sql`${table.totalVnd} = ${table.subtotalVnd} - ${table.discountVnd} + ${table.shippingVnd}`
const partsInRange = (table: Totals) =>
  sql`${table.subtotalVnd} > 0 and ${table.discountVnd} between 0 and ${table.subtotalVnd} and ${table.shippingVnd} >= 0`
const ofUser = (name: string, table: { sandboxId: AnyPgColumn }, column: AnyPgColumn) =>
  foreignKey({ name, columns: [table.sandboxId, column], foreignColumns: [users.sandboxId, users.id] })

export const addresses = pgTable(
  'addresses',
  {
    ...inSandbox(),
    userId: uuid('user_id').notNull(),
    recipient: text('recipient').notNull(),
    phone: text('phone').notNull(),
    line: text('line').notNull(),
    province: text('province').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('addresses_one_per_user').on(table.sandboxId, table.userId),
    ofUser('addresses_user', table, table.userId).onDelete('cascade'),
  ],
)

export const uploads = pgTable(
  'uploads',
  {
    ...inSandbox(),
    ownerId: uuid('owner_id').notNull(),
    place: integer('place').notNull(),
    pathname: text('pathname').notNull(),
    bytes: integer('bytes'),
    width: integer('width'),
    height: integer('height'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('uploads_place').on(table.sandboxId, table.place),
    ofUser('uploads_owner', table, table.ownerId).onDelete('cascade'),
    check('uploads_at_most_six', sql`${table.place} between 1 and 6`),
    check('uploads_measured_when_stored', sql`num_nulls(${table.bytes}, ${table.width}, ${table.height}) in (0, 3)`),
  ],
)

export const uploadRemovals = pgTable('upload_removals', {
  pathname: text('pathname').primaryKey(),
  queuedAt: moment('queued_at').notNull().defaultNow(),
})

export const vouchers = pgTable(
  'vouchers',
  {
    ...inSandbox(),
    code: text('code').notNull(),
    kind: voucherKind('kind').notNull(),
    value: integer('value').notNull(),
    maxDiscountVnd: integer('max_discount_vnd'),
    minSpendVnd: integer('min_spend_vnd').notNull().default(0),
    startsAt: moment('starts_at').notNull(),
    endsAt: moment('ends_at').notNull(),
    usageLimit: integer('usage_limit').notNull(),
    usedCount: integer('used_count').notNull().default(0),
    active: boolean('active').notNull().default(true),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('vouchers_code_per_sandbox').on(table.sandboxId, table.code),
    check('vouchers_used_within_the_limit', sql`${table.usedCount} between 0 and ${table.usageLimit}`),
    check('vouchers_value_fits_its_kind', sql`${table.value} >= 1 and (${table.kind} <> 'percent' or ${table.value} <= 100)`),
    check('vouchers_amounts_in_range', sql`${table.minSpendVnd} >= 0 and ${table.maxDiscountVnd} >= 1`),
    check('vouchers_starts_before_it_ends', sql`${table.startsAt} < ${table.endsAt}`),
  ],
)

export const checkouts = pgTable(
  'checkouts',
  {
    ...inSandbox(),
    buyerId: uuid('buyer_id').notNull(),
    idempotencyKey: uuid('idempotency_key').notNull(),
    paymentMethod: paymentMethod('payment_method').notNull(),
    voucherId: uuid('voucher_id'),
    ...totals(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('checkouts_key_per_buyer').on(table.sandboxId, table.buyerId, table.idempotencyKey),
    ofUser('checkouts_buyer', table, table.buyerId).onDelete('restrict'),
    foreignKey({
      name: 'checkouts_voucher',
      columns: [table.sandboxId, table.voucherId],
      foreignColumns: [vouchers.sandboxId, vouchers.id],
    }).onDelete('restrict'),
    check('checkouts_total_adds_up', totalAddsUp(table)),
    check('checkouts_parts_in_range', partsInRange(table)),
  ],
)

export const orders = pgTable(
  'orders',
  {
    ...inSandbox(),
    checkoutId: uuid('checkout_id').notNull(),
    shopId: uuid('shop_id').notNull(),
    status: orderStatus('status').notNull().default('pending'),
    paymentStatus: paymentStatus('payment_status').notNull(),
    ...totals(),
    recipient: text('recipient').notNull(),
    phone: text('phone').notNull(),
    addressLine: text('address_line').notNull(),
    province: text('province').notNull(),
    cancelReason: text('cancel_reason'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('orders_one_per_shop_in_a_checkout').on(table.sandboxId, table.checkoutId, table.shopId),
    foreignKey({
      name: 'orders_checkout',
      columns: [table.sandboxId, table.checkoutId],
      foreignColumns: [checkouts.sandboxId, checkouts.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'orders_shop',
      columns: [table.sandboxId, table.shopId],
      foreignColumns: [shops.sandboxId, shops.id],
    }).onDelete('restrict'),
    check('orders_total_adds_up', totalAddsUp(table)),
    check('orders_parts_in_range', partsInRange(table)),
    check('orders_cancel_reason_within_its_bound', sql`char_length(${table.cancelReason}) <= 200`),
  ],
)

const ofOrder = (name: string, table: { sandboxId: AnyPgColumn; orderId: AnyPgColumn }) =>
  foreignKey({ name, columns: [table.sandboxId, table.orderId], foreignColumns: [orders.sandboxId, orders.id] })

export const orderItems = pgTable(
  'order_items',
  {
    ...inSandbox(),
    orderId: uuid('order_id').notNull(),
    productId: uuid('product_id').notNull(),
    title: text('title').notNull(),
    titleEn: text('title_en'),
    unitPriceVnd: integer('unit_price_vnd').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotalVnd: integer('line_total_vnd').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('order_items_one_line_per_product').on(table.sandboxId, table.orderId, table.productId),
    ofOrder('order_items_order', table).onDelete('cascade'),
    foreignKey({
      name: 'order_items_product',
      columns: [table.sandboxId, table.productId],
      foreignColumns: [products.sandboxId, products.id],
    }).onDelete('restrict'),
    check('order_items_line_total', sql`${table.lineTotalVnd} = ${table.unitPriceVnd} * ${table.quantity}`),
    check('order_items_price_and_quantity_positive', sql`${table.unitPriceVnd} > 0 and ${table.quantity} > 0`),
  ],
)

export const orderEvents = pgTable(
  'order_events',
  {
    ...inSandbox(),
    orderId: uuid('order_id').notNull(),
    fromStatus: orderStatus('from_status'),
    toStatus: orderStatus('to_status').notNull(),
    actorId: uuid('actor_id').notNull(),
    actorRole: userRole('actor_role').notNull(),
    note: text('note'),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    ofOrder('order_events_order', table).onDelete('cascade'),
    ofUser('order_events_actor', table, table.actorId).onDelete('restrict'),
  ],
)

export const walletEntries = pgTable(
  'wallet_entries',
  {
    ...inSandbox(),
    userId: uuid('user_id').notNull(),
    amountVnd: integer('amount_vnd').notNull(),
    reason: walletReason('reason').notNull(),
    checkoutId: uuid('checkout_id'),
    orderId: uuid('order_id'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    uniqueIndex('wallet_entries_one_payment_for_a_checkout').on(table.sandboxId, table.checkoutId).where(sql`${table.reason} = 'payment'`),
    uniqueIndex('wallet_entries_one_refund_for_an_order').on(table.sandboxId, table.orderId).where(sql`${table.reason} = 'refund'`),
    ofUser('wallet_entries_user', table, table.userId).onDelete('restrict'),
    foreignKey({
      name: 'wallet_entries_checkout',
      columns: [table.sandboxId, table.checkoutId],
      foreignColumns: [checkouts.sandboxId, checkouts.id],
    }).onDelete('restrict'),
    ofOrder('wallet_entries_order', table).onDelete('restrict'),
    check(
      'wallet_entries_reason_matches_what_it_moves',
      sql`case ${table.reason}
        when 'seed' then ${table.amountVnd} > 0 and ${table.checkoutId} is null and ${table.orderId} is null
        when 'payment' then ${table.amountVnd} < 0 and ${table.checkoutId} is not null and ${table.orderId} is null
        else ${table.amountVnd} > 0 and ${table.orderId} is not null
      end`,
    ),
  ],
)

export const voucherRedemptions = pgTable(
  'voucher_redemptions',
  {
    ...inSandbox(),
    voucherId: uuid('voucher_id').notNull(),
    userId: uuid('user_id').notNull(),
    checkoutId: uuid('checkout_id').notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('voucher_redemptions_once_per_buyer').on(table.sandboxId, table.voucherId, table.userId),
    unique('voucher_redemptions_one_for_a_checkout').on(table.sandboxId, table.checkoutId),
    foreignKey({
      name: 'voucher_redemptions_voucher',
      columns: [table.sandboxId, table.voucherId],
      foreignColumns: [vouchers.sandboxId, vouchers.id],
    }).onDelete('cascade'),
    ofUser('voucher_redemptions_user', table, table.userId).onDelete('cascade'),
    foreignKey({
      name: 'voucher_redemptions_checkout',
      columns: [table.sandboxId, table.checkoutId],
      foreignColumns: [checkouts.sandboxId, checkouts.id],
    }).onDelete('cascade'),
  ],
)

export const reviews = pgTable(
  'reviews',
  {
    ...inSandbox(),
    orderItemId: uuid('order_item_id').notNull(),
    productId: uuid('product_id').notNull(),
    authorId: uuid('author_id').notNull(),
    rating: integer('rating').notNull(),
    body: text('body').notNull().default(''),
    status: reviewStatus('status').notNull().default('visible'),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    unique('reviews_one_for_an_order_item').on(table.sandboxId, table.orderItemId),
    foreignKey({
      name: 'reviews_order_item',
      columns: [table.sandboxId, table.orderItemId],
      foreignColumns: [orderItems.sandboxId, orderItems.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'reviews_product',
      columns: [table.sandboxId, table.productId],
      foreignColumns: [products.sandboxId, products.id],
    }).onDelete('restrict'),
    ofUser('reviews_author', table, table.authorId).onDelete('restrict'),
    check('reviews_rating_one_to_five', sql`${table.rating} between 1 and 5`),
    check('reviews_body_within_its_bound', sql`char_length(${table.body}) <= 500`),
  ],
)

export const auditLog = pgTable(
  'audit_log',
  {
    ...inSandbox(),
    actorId: uuid('actor_id').notNull(),
    action: auditAction('action').notNull(),
    targetType: auditTarget('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    detail: text('detail'),
    at: moment('at').notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.sandboxId, table.id] }),
    ofUser('audit_log_actor', table, table.actorId).onDelete('restrict'),
    check('audit_log_detail_within_its_bound', sql`char_length(${table.detail}) <= 200`),
  ],
)
