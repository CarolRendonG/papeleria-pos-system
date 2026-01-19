# Instructions to Fix "product_categories" Error

You are seeing the error `error: no existe la relación «product_categories»` because the database schema is not up to date with the latest changes for the Inventory module.

I have re-added the temporary endpoint to update the schema. Please try running the `curl` command again.

**Steps:**

1.  **Make sure the server is running.** You can run the server with the command `npx ts-node server.ts`.
2.  **Open a new terminal or command prompt.**
3.  **Run the following command** to trigger the database schema update:

    ```bash
    curl -X POST http://localhost:3001/api/admin/update-inventory-schema
    ```

After running this command, you should see a success message. The error should then be resolved, and the inventory module should work correctly.

**If the error persists, you can run the SQL code manually.** The file `update_inventory_schema.sql` contains the necessary commands.

**Important:** After you have successfully updated the schema, please let me know, and I will remove the temporary update logic from the server.