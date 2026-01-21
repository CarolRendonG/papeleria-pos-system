  ALTER TABLE product_presentations ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2) DEFAULT
   0;