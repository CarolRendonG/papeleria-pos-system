# Instructions to Fix Slow Customer Search

The customer search is slow because the database is missing indexes on the `customers` table. I have created a SQL script to add these indexes.

**Steps:**

1.  **Open a terminal or command prompt.**
2.  **Navigate to the project directory:** `c:\Users\carol\OneDrive\Imágenes\Escritorio\Punto de venta`
3.  **Run the following command** to apply the indexes. You will be prompted for the password for the `postgres` user.

    ```bash
    psql -U postgres -d papelcontrol_db -f add_customer_indexes.sql
    ```

After running this command, the database will be updated, and the customer search should be much faster.
