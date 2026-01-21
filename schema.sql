-- Schema for Papelería Yair POS (PostgreSQL)
-- Safe to run multiple times (CREATE IF NOT EXISTS)

-- Extensions needed for text search and UUIDs
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "unaccent";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- Sequences
CREATE SEQUENCE IF NOT EXISTS sale_folio_seq START 1;

-- Core catalog
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text UNIQUE NOT NULL,
  name text NOT NULL,
  category text,
  base_unit text DEFAULT 'pieza',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_presentations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  presentation_name text NOT NULL,
  price_sale numeric(12,2) NOT NULL DEFAULT 0,
  cost_price numeric(12,2) DEFAULT 0,
  conversion_factor integer NOT NULL DEFAULT 1,
  barcode text UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_product_presentations_product_id ON product_presentations(product_id);

CREATE TABLE IF NOT EXISTS product_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,
  presentation_id uuid REFERENCES product_presentations(id) ON DELETE CASCADE,
  alias_text text NOT NULL,
  priority integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS price_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,

  min_qty_base NUMERIC(12,4) NOT NULL,
  price_sale NUMERIC(12,2) NOT NULL,

  priority INT DEFAULT 1,
  is_active BOOLEAN DEFAULT TRUE,

  created_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_tiers_product_qty ON price_tiers(product_id, min_qty_base DESC);

-- Stores, Customers, and Sales
CREATE TABLE IF NOT EXISTS stores (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  address text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Payments and sales
CREATE TABLE IF NOT EXISTS payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL,
  customer_id uuid,
  total numeric(12,2) NOT NULL,
  payment_method text NOT NULL,
  status text NOT NULL DEFAULT 'PAID',
  folio text NOT NULL DEFAULT (
    'F' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('sale_folio_seq')::text, 5, '0')
  ),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_sales_folio ON sales(folio);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  amount numeric(12,2) NOT NULL,
  payment_method_id uuid NOT NULL REFERENCES payment_methods(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_presentation_id uuid NOT NULL REFERENCES product_presentations(id),
  qty numeric(12,3) NOT NULL,
  unit_price numeric(12,2) NOT NULL,
  conversion_factor_snapshot integer NOT NULL,
  description_snapshot text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);

-- Inventory
CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES products(id),
  movement_type text NOT NULL,
  qty_base numeric(12,3) NOT NULL,
  reference_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock (
  store_id uuid NOT NULL,
  product_id uuid NOT NULL REFERENCES products(id),
  qty_base numeric(12,3) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (store_id, product_id)
);

-- Async events/outbox
CREATE TABLE IF NOT EXISTS outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  payload jsonb NOT NULL,
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_outbox_events_processed_at ON outbox_events(processed_at);

-- Search catalog used by /school-lists/analyze
CREATE TABLE IF NOT EXISTS search_catalog (
  id bigserial PRIMARY KEY,
  presentation_id uuid NOT NULL REFERENCES product_presentations(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  searchable_text text NOT NULL,
  popularity_score numeric(10,2) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_search_catalog_trgm ON search_catalog USING gin (searchable_text gin_trgm_ops);

-- Minimal seed data
INSERT INTO stores (id, name, address, phone)
VALUES ('00000000-0000-0000-0000-000000000001', 'Papelería Yair', 'Prof. Narno Arcos Taquillo 30, Las Cuevitas, 39049 Chilpancingo, Guerrero.', '74-7207-5641')
ON CONFLICT (id) DO NOTHING;

INSERT INTO payment_methods (code, name)
VALUES ('CASH', 'Efectivo')
ON CONFLICT (code) DO NOTHING;

-- Parked Sales (temporary, local-only cart state)
CREATE TABLE IF NOT EXISTS parked_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL, -- REFERENCES stores(id) should be added when stores table is definite
  label VARCHAR(100), -- "Sra. copias", "Lista Juanita", etc.
  cart_snapshot JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_parked_sales_store ON parked_sales(store_id, created_at DESC);

-- Presentation Types (Pieza, Paquete, Caja, etc.)
CREATE TABLE IF NOT EXISTS presentation_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  default_factor INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed default presentation types
INSERT INTO presentation_types (name, default_factor) VALUES
  ('Pieza', 1),
  ('Paquete', 10),
  ('Caja', 12)
ON CONFLICT (name) DO NOTHING;

-- =============================================
-- PURCHASING MODULE
-- =============================================

-- Suppliers (Proveedores)
CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  observations TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Purchases (Compras - cabecera)
CREATE TABLE IF NOT EXISTS purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID REFERENCES suppliers(id),
  store_id UUID NOT NULL,
  purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
  external_ref TEXT,
  comments TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT, POSTED
  posted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);
CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(status);

-- Purchase Lines (Líneas de compra)
CREATE TABLE IF NOT EXISTS purchase_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_presentation_id UUID NOT NULL REFERENCES product_presentations(id),
  quantity NUMERIC(12,3) NOT NULL,
  cost_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  conversion_factor_snapshot INTEGER NOT NULL DEFAULT 1,
  presentation_name_snapshot TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_lines_purchase ON purchase_lines(purchase_id);

-- Migration: Add cost_price to product_presentations if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'product_presentations' AND column_name = 'cost_price'
    ) THEN
        ALTER TABLE product_presentations ADD COLUMN cost_price NUMERIC(12,2) DEFAULT 0;
    END IF;
END $$;