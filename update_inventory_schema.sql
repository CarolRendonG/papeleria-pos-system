-- This script updates the schema for the Inventory module.

-- Step 1: Add a 'stock_min' column to the products table to track the minimum desired stock level.
ALTER TABLE products
ADD COLUMN IF NOT EXISTS stock_min NUMERIC(10, 2) NOT NULL DEFAULT 0.00;

-- Step 2: Add user, reason, and comment to inventory_movements.
ALTER TABLE inventory_movements
ADD COLUMN IF NOT EXISTS user_id UUID,
ADD COLUMN IF NOT EXISTS reason TEXT,
ADD COLUMN IF NOT EXISTS comment TEXT;

-- Step 3: Create the product_categories table.
CREATE TABLE IF NOT EXISTS product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Step 4: Add a category_id to the products table.
ALTER TABLE products
ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES product_categories(id);