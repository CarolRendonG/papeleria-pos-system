// db/purchasing.ts
import { query } from './db.ts';
import { DEFAULT_STORE_UUID } from '../config.ts';

// --- Supplier Management ---

export const getSuppliers = async () => {
  const result = await query('SELECT * FROM suppliers ORDER BY name');
  return result.rows;
};

export const getSupplierById = async (id: string) => {
    const result = await query('SELECT * FROM suppliers WHERE id = $1', [id]);
    return result.rows[0] || null;
}

export const createSupplier = async (supplier: { name: string, contact_person?: string, phone?: string, observations?: string }) => {
  const { name, contact_person, phone, observations } = supplier;
  const result = await query(
    'INSERT INTO suppliers (name, contact_person, phone, observations) VALUES ($1, $2, $3, $4) RETURNING *',
    [name, contact_person, phone, observations]
  );
  return result.rows[0];
};

export const updateSupplier = async (id: string, supplier: { name: string, contact_person?: string, phone?: string, observations?: string }) => {
  const { name, contact_person, phone, observations } = supplier;
  const result = await query(
    'UPDATE suppliers SET name = $1, contact_person = $2, phone = $3, observations = $4, updated_at = now() WHERE id = $5 RETURNING *',
    [name, contact_person, phone, observations, id]
  );
  return result.rows[0];
};


// --- Purchase Management ---

export const getPurchases = async () => {
    const result = await query(`
        SELECT 
            p.*, 
            s.name as supplier_name,
            (SELECT COUNT(*) FROM purchase_lines pl WHERE pl.purchase_id = p.id) as line_count
        FROM purchases p
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        ORDER BY p.created_at DESC
    `);
    return result.rows;
}

export const getPurchaseById = async (id: string) => {
    const purchaseResult = await query(`
        SELECT p.*, s.name as supplier_name
        FROM purchases p
        LEFT JOIN suppliers s ON p.supplier_id = s.id
        WHERE p.id = $1
    `, [id]);
    if (purchaseResult.rows.length === 0) return null;

    const linesResult = await query(`
        SELECT
            pl.*,
            pr.name as product_name
        FROM purchase_lines pl
        LEFT JOIN product_presentations pp ON pl.product_presentation_id = pp.id
        LEFT JOIN products pr ON pp.product_id = pr.id
        WHERE pl.purchase_id = $1
    `, [id]);

    return { ...purchaseResult.rows[0], lines: linesResult.rows };
}

export const createPurchase = async (purchase: { supplier_id?: string, purchase_date: Date, external_ref?: string, comments?: string, lines: any[] }) => {
    const { supplier_id, purchase_date, external_ref, comments, lines } = purchase;

    if (!lines || lines.length === 0) {
        throw new Error('A purchase must have at least one line item.');
    }

    try {
        await query('BEGIN');
        // Create purchase header
        const purchaseResult = await query(
            `INSERT INTO purchases (supplier_id, store_id, purchase_date, external_ref, comments, status)
             VALUES ($1, $2, $3, $4, $5, 'DRAFT') RETURNING id`,
            [supplier_id, DEFAULT_STORE_UUID, purchase_date, external_ref, comments]
        );
        const purchaseId = purchaseResult.rows[0].id;

        // Create purchase lines
        for (const line of lines) {
            // Get snapshot data from product_presentations
            const presResult = await query(
                'SELECT conversion_factor, presentation_name FROM product_presentations WHERE id = $1',
                [line.product_presentation_id]
            );
            if (presResult.rows.length === 0) throw new Error(`Presentation with ID ${line.product_presentation_id} not found.`);
            const snapshot = presResult.rows[0];

            await query(
                `INSERT INTO purchase_lines (purchase_id, product_presentation_id, quantity, cost_price, conversion_factor_snapshot, presentation_name_snapshot)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [purchaseId, line.product_presentation_id, line.quantity, line.cost_price, snapshot.conversion_factor, snapshot.presentation_name]
            );
        }

        await query('COMMIT');
        return getPurchaseById(purchaseId);
    } catch (err) {
        await query('ROLLBACK');
        throw err; // Re-throw to be handled by the route
    }
}

export const updatePurchase = async (id: string, purchase: { supplier_id?: string, purchase_date: Date, external_ref?: string, comments?: string, lines: any[] }) => {
    // Similar to create, but deletes old lines first.
    // IMPORTANT: Can only be done on DRAFT purchases.
    const { supplier_id, purchase_date, external_ref, comments, lines } = purchase;

    try {
        await query('BEGIN');
        
        const existingPurchase = await query("SELECT status FROM purchases WHERE id = $1", [id]);
        if(existingPurchase.rows.length === 0) throw new Error("Purchase not found");
        if(existingPurchase.rows[0].status !== 'DRAFT') throw new Error("Only DRAFT purchases can be edited.");

        // Update header
        await query(
            `UPDATE purchases SET supplier_id=$1, purchase_date=$2, external_ref=$3, comments=$4 WHERE id=$5`,
            [supplier_id, purchase_date, external_ref, comments, id]
        );

        // Nuke and pave lines
        await query('DELETE FROM purchase_lines WHERE purchase_id = $1', [id]);
        for (const line of lines) {
             const presResult = await query(
                'SELECT conversion_factor, presentation_name FROM product_presentations WHERE id = $1',
                [line.product_presentation_id]
            );
            if (presResult.rows.length === 0) throw new Error(`Presentation with ID ${line.product_presentation_id} not found.`);
            const snapshot = presResult.rows[0];

            await query(
                `INSERT INTO purchase_lines (purchase_id, product_presentation_id, quantity, cost_price, conversion_factor_snapshot, presentation_name_snapshot)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [id, line.product_presentation_id, line.quantity, line.cost_price, snapshot.conversion_factor, snapshot.presentation_name]
            );
        }

        await query('COMMIT');
        return getPurchaseById(id);
    } catch(err) {
        await query('ROLLBACK');
        throw err;
    }
}


export const deleteDraftPurchase = async (id: string) => {
    try {
        await query('BEGIN');
        const existingPurchase = await query("SELECT status FROM purchases WHERE id = $1", [id]);
        if(existingPurchase.rows.length === 0) return { rowCount: 0 }; // Not found is not an error
        if(existingPurchase.rows[0].status !== 'DRAFT') throw new Error("Only DRAFT purchases can be deleted.");

        // Deleting the purchase will cascade to lines
        const result = await query('DELETE FROM purchases WHERE id = $1', [id]);
        await query('COMMIT');
        return { rowCount: result.rowCount };
    } catch(err) {
        await query('ROLLBACK');
        throw err;
    }
}

export const postPurchaseTransaction = async (purchaseId: string) => {
    try {
        await query('BEGIN');

        // 1. Lock and verify purchase status
        const purchaseRes = await query("SELECT status, store_id FROM purchases WHERE id = $1 FOR UPDATE", [purchaseId]);
        if(purchaseRes.rows.length === 0) throw new Error("Purchase not found");
        const purchase = purchaseRes.rows[0];
        if(purchase.status !== 'DRAFT') throw new Error("Only DRAFT purchases can be posted.");

        // 2. Get purchase lines (including cost_price and product_presentation_id for cost update)
        const linesRes = await query(
            `SELECT pl.quantity, pl.conversion_factor_snapshot, pl.cost_price, pl.product_presentation_id, pp.product_id
             FROM purchase_lines pl
             JOIN product_presentations pp ON pl.product_presentation_id = pp.id
             WHERE pl.purchase_id = $1`,
            [purchaseId]
        );
        const lines = linesRes.rows;
        if(lines.length === 0) throw new Error("Cannot post a purchase with no items.");

        // 3. Update purchase status to POSTED
        await query("UPDATE purchases SET status = 'POSTED', posted_at = now() WHERE id = $1", [purchaseId]);

        // 4. Create inventory movements and update stock for each line
        for (const line of lines) {
            const qtyBase = line.quantity * line.conversion_factor_snapshot;

            // a. Insert movement
            await query(
                `INSERT INTO inventory_movements (store_id, product_id, movement_type, qty_base, reference_id)
                 VALUES ($1, $2, 'PURCHASE', $3, $4)`,
                [purchase.store_id, line.product_id, qtyBase, purchaseId]
            );

            // b. Upsert stock
            await query(
                `INSERT INTO stock (store_id, product_id, qty_base, updated_at)
                 VALUES ($1, $2, $3, now())
                 ON CONFLICT (store_id, product_id)
                 DO UPDATE SET qty_base = stock.qty_base + $3, updated_at = now()`,
                [purchase.store_id, line.product_id, qtyBase]
            );

            // c. Update cost_price in products table (cost per base unit)
            // Calculate: cost per base unit = purchase cost per presentation / conversion factor
            if (line.cost_price && line.cost_price > 0 && line.conversion_factor_snapshot > 0) {
                const costPerBaseUnit = line.cost_price / line.conversion_factor_snapshot;
                await query(
                    `UPDATE products SET cost_price = $1 WHERE id = $2`,
                    [costPerBaseUnit, line.product_id]
                );
            }
        }

        await query('COMMIT');
        return getPurchaseById(purchaseId);

    } catch (err) {
        await query('ROLLBACK');
        throw err;
    }
}
