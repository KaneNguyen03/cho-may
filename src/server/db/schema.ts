import { sql } from 'drizzle-orm'
import {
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
