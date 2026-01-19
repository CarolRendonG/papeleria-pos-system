# Instructions to Fix Accounts Receivable Bug

The application has a bug where customers who have paid off their balance are not re-appearing in the accounts receivable list when they make a new credit purchase.

This is because the database schema is out of date. The `customers` table is missing a `balance` column, and the `customer_credit_movements` table is missing.

To fix this, you need to apply the SQL script in `add_accounts_receivable.sql` to your PostgreSQL database.

**Steps:**

1.  Open a terminal or command prompt.
2.  Navigate to the project directory: `c:\Users\carol\OneDrive\Imágenes\Escritorio\Punto de venta`
3.  Run the following command to apply the schema changes. You will be prompted for the password for the `postgres` user.

    ```bash
    psql -U postgres -d papelcontrol_db -f add_accounts_receivable.sql
    ```

After running this command, the database schema will be updated, and the bug should be fixed. You may need to restart the application for the changes to take effect.
