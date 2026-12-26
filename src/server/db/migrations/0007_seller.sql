ALTER TABLE "shops" ADD COLUMN "picture" text;--> statement-breakpoint
UPDATE "shops" SET "picture" = seeded.picture
FROM (VALUES
  ('may-tre-la', 'gio-may'),
  ('vuon-cao-nguyen', 'ca-phe-hat'),
  ('tiem-pho-nho', 'tui-da'),
  ('goc-cay-san-thuong', 'sen-da'),
  ('huong-moc', 'xa-phong'),
  ('tiem-giay-muc', 'but-may')
) AS seeded (slug, picture)
WHERE "shops"."slug" = seeded.slug AND "shops"."picture" IS NULL;
