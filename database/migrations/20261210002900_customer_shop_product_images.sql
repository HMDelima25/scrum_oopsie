ALTER TABLE public.product
  ADD COLUMN shop_image_tile smallint CHECK (shop_image_tile BETWEEN 0 AND 15);

-- Each tile points to an illustration in the bundled customer catalog sheet.
UPDATE public.product AS product
SET shop_image_tile = images.tile
FROM (VALUES
  ('AD0001',0),('AD0002',0),('AD0003',1),('AD0004',0),
  ('AK0001',2),('AK0002',3),('AK0003',3),
  ('AM0001',4),('AM0002',4),('AM0003',3),('AM0004',4),('AM0005',4),
  ('AP0001',5),('AP0002',5),('AP0003',5),
  ('MD0001',6),('MD0002',6),('MD0003',6),('MD0004',6),('MD0005',6),('MD0006',6),
  ('MP0001',7),('MP0002',7),('MP0003',7),('MP0004',7),
  ('NB0001',2),('NB0002',2),('NB0003',2),('NB0004',2),('NB0005',2),
  ('NH0001',8),('NH0002',8),('NH0003',8),
  ('NT0001',9),('NT0002',9),('NT0003',9),('NT0004',9),('NT0005',9),('NT0006',9),
  ('PA0001',10),('PA0002',10),
  ('PC0001',11),('PC0002',11),('PC0003',11),('PC0004',11),
  ('PF0001',12),('PF0002',12),('PF0003',12),('PF0004',12),('PF0005',12),('PF0006',12),
  ('PR0001',13),('PR0002',13),('PR0003',13),
  ('PS0001',14),('PS0002',12),('PS0003',14)
) AS images(code,tile)
WHERE product.prodcode = images.code;

INSERT INTO public.app_migration(version) VALUES ('202612100029_customer_shop_product_images');
NOTIFY pgrst,'reload schema';
