-- Schema for Purchasing Module (PostgreSQL)
-- Safe to run multiple times (CREATE IF NOT EXISTS)

-- Supplier Management
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_person text,
  phone text,
  observations text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);

-- Purchase header
CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  store_id uuid NOT NULL REFERENCES stores(id),
  
  purchase_date timestamptz NOT NULL DEFAULT now(),
  external_ref text,
  comments text,
  
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'POSTED', 'CANCELLED')),
  
  created_at timestamptz NOT NULL DEFAULT now(),
  posted_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_purchases_status ON purchases(status);
CREATE INDEX IF NOT EXISTS idx_purchases_supplier_id ON purchases(supplier_id);

-- Purchase line items
CREATE TABLE IF NOT EXISTS purchase_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  product_presentation_id uuid NOT NULL REFERENCES product_presentations(id),
  
  quantity numeric(12,3) NOT NULL,
  cost_price numeric(12,2),
  
  -- Snapshot data for historical accuracy
  conversion_factor_snapshot integer NOT NULL,
  presentation_name_snapshot text NOT NULL,

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_purchase_lines_purchase_id ON purchase_lines(purchase_id);
