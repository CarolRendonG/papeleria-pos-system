-- Agregar costo de proveedor al producto padre (costo por unidad base)
ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2) DEFAULT 0;

-- Agregar ubicación física del producto en la tienda
ALTER TABLE products ADD COLUMN IF NOT EXISTS location VARCHAR(100);