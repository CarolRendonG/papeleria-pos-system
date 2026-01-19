-- This script adds the necessary schema changes for the Accounts Receivable module.

-- Step 1: Add a 'balance' column to the customers table to track their debt.
-- A positive balance means the customer owes money.
ALTER TABLE customers
ADD COLUMN IF NOT EXISTS balance NUMERIC(10, 2) NOT NULL DEFAULT 0.00;

-- Step 2: Create a table to log all credit-related movements for a customer.
CREATE TABLE IF NOT EXISTS customer_credit_movements (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    sale_id uuid REFERENCES sales(id) ON DELETE SET NULL, -- Link to the sale if it's a credit purchase
    movement_type TEXT NOT NULL, -- 'CREDIT_SALE' or 'PAYMENT'
    amount NUMERIC(10, 2) NOT NULL, -- The amount of the transaction (positive for sales, negative for payments)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add indexes for faster querying
CREATE INDEX IF NOT EXISTS idx_customer_credit_movements_customer_id ON customer_credit_movements(customer_id);

-- Step 3: Update the 'sales' table status for credit sales.
-- We can add a new status or handle it in the application logic.
-- For now, we will change the status of the sale to 'CREDIT' if the payment method is credit.
-- And we will no longer insert into the 'payments' table for credit sales.
