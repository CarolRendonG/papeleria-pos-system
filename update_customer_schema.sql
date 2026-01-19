-- This script modifies the customers table to use UUIDs for IDs
-- and ensures the sales table has the correct foreign key.
-- WARNING: This may fail if you have existing data in customers and sales
-- that is not correctly linked.

-- Step 1: Drop the existing foreign key on sales.customer_id if it exists, to be safe.
-- This might error if it doesn't exist, which is okay.
ALTER TABLE sales DROP CONSTRAINT IF EXISTS fk_sales_customers;

-- Step 2: Drop the old customers table if it exists with a serial ID.
DROP TABLE IF EXISTS customers;

-- Step 3: Recreate the customers table with a UUID primary key.
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(20) UNIQUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  total_purchases NUMERIC(10, 2) DEFAULT 0.00
);

-- Add indexes for faster searching
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm ON customers USING gin (name gin_trgm_ops);

-- Step 4: Add the foreign key constraint back to the sales table.
-- This ensures that any customer_id in the sales table must match a valid customer.
ALTER TABLE sales
ADD CONSTRAINT fk_sales_customers
FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL;

-- Note: After running this, your existing customer IDs will be gone.
-- You will need to re-create your customer records.
-- The error "invalid input syntax for type uuid" happens because the old
-- customer IDs were integers (1, 2, 3...), but the database now expects
-- a UUID (e.g., 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11').
