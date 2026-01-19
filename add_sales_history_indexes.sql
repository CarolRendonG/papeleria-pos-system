-- This script adds indexes to the 'sales' table to optimize
-- the performance of the new Sales History module, which will
-- heavily filter and sort the sales records.

-- Index for sorting by date, which is the default order.
-- A descending index is often better for "most recent first" queries.
CREATE INDEX IF NOT EXISTS idx_sales_created_at_desc ON sales(created_at DESC);

-- Index for filtering by payment method.
CREATE INDEX IF NOT EXISTS idx_sales_payment_method ON sales(payment_method);

-- Index for filtering by customer.
-- The sales table already has a customer_id column.
CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON sales(customer_id);

-- Index for filtering by total amount.
CREATE INDEX IF NOT EXISTS idx_sales_total ON sales(total);

-- Note: An index on the 'folio' column (ux_sales_folio) already exists
-- as a unique index, so we don't need to add another one.
