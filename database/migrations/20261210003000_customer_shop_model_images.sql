ALTER TABLE public.product
  ADD COLUMN shop_model_image smallint CHECK (shop_model_image BETWEEN 0 AND 56);

UPDATE public.product AS product
SET shop_model_image = illustrations.tile
FROM (VALUES
('AD0001',0),('AD0002',1),('AD0003',2),('AD0004',3),('AK0001',4),('AK0002',5),
('AK0003',6),('AM0001',7),('AM0002',8),('AM0003',9),('AM0004',10),('AM0005',11),
('AP0001',12),('AP0002',13),('AP0003',14),('MD0001',15),('MD0002',16),('MD0003',17),
('MD0004',18),('MD0005',19),('MD0006',20),('MP0001',21),('MP0002',22),('MP0003',23),
('MP0004',24),('NB0001',25),('NB0002',26),('NB0003',27),('NB0004',28),('NB0005',29),
('NH0001',30),('NH0002',31),('NH0003',32),('NT0001',33),('NT0002',34),('NT0003',35),
('NT0004',36),('NT0005',37),('NT0006',38),('PA0001',39),('PA0002',40),('PC0001',41),
('PC0002',42),('PC0003',43),('PC0004',44),('PF0001',45),('PF0002',46),('PF0003',47),
('PF0004',48),('PF0005',49),('PF0006',50),('PR0001',51),('PR0002',52),('PR0003',53),
('PS0001',54),('PS0002',55),('PS0003',56)
) AS illustrations(code,tile)
WHERE product.prodcode = illustrations.code;

INSERT INTO public.app_migration(version) VALUES ('202612100030_customer_shop_model_images');
NOTIFY pgrst,'reload schema';
