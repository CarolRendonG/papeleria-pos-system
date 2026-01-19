import 'dotenv/config'; // <--- AGREGA ESTO AL PRINCIPIO
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { query } from './db/db.ts';
import * as PurchasingDB from './db/purchasing.ts';

// Cargamos variables de entorno antes de cualquier otra cosa
// Nota: En este entorno se asume que process.env ya está poblado
const app = express();
const PORT = process.env.PORT || 3001;

// Configuración de Middlewares
app.use(cors() as any);
app.use(express.json() as any);

/**
 * CONFIGURACIÓN DE SUCURSAL
 * El UUID se obtiene del entorno para permitir flexibilidad en despliegues.
 */
import { DEFAULT_STORE_UUID } from './constants.ts';

/**
 * 1. Catálogo: Búsqueda por Código de Barras
 */
app.get('/api/presentations/barcode/:code', async (req, res) => {
  const { code } = req.params;
  try {
    const result = await query(
      `SELECT p.id as product_id, p.name as product_name, p.sku, 
              pp.id as product_presentation_id, pp.presentation_name, 
              pp.price_sale as price, pp.conversion_factor
       FROM product_presentations pp
       JOIN products p ON pp.product_id = p.id
       WHERE pp.barcode = $1 AND pp.is_active = true`,
      [code]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Producto no encontrado' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Error al consultar producto' });
  }
});

/**
 * 2. Motor de Listas Escolares (Matching con unaccent y trigramas)
 */
app.post('/api/school-lists/analyze', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Texto vacío' });

  const lines = text.split('\n').filter((l: string) => l.trim().length > 0);
  
  try {
    const analyzedLines = await Promise.all(lines.map(async (line: string) => {
      const qtyMatch = line.match(/^(\d+)/);
      const qty = qtyMatch ? parseInt(qtyMatch[1]) : 1;
      const cleanText = line.replace(/^\d+/, '').trim();

      // Buscamos con unaccent para ignorar tildes. Requiere extensión unaccent en Postgres.
      const matches = await query(
        `SELECT sc.presentation_id, p.name as product_name,
                pp.presentation_name, pp.price_sale as price,
                similarity(unaccent(sc.searchable_text), unaccent($1)) as score
         FROM search_catalog sc
         JOIN product_presentations pp ON sc.presentation_id = pp.id
         JOIN products p ON pp.product_id = p.id
         WHERE similarity(unaccent(sc.searchable_text), unaccent($1)) > 0.12
         ORDER BY score DESC
         LIMIT 5`,
        [cleanText]
      );
      
      return {
        id: crypto.randomUUID(),
        rawText: line,
        qty,
        suggestions: matches.rows,
        match: matches.rows[0] || null,
        confidence: matches.rows[0]?.score || 0,
        status: 'pending'
      };
    }));
    
    res.json(analyzedLines);
  } catch (err) {
    console.error("Analysis Error:", err);
    res.status(500).json({ error: 'Error analizando la lista' });
  }
});

/**
 * 3. Checkout: Transacción Atómica
 */
app.post('/api/sales/checkout', async (req, res) => {
  const { items, payment_method, customer_id } = req.body;
  
  // VALIDACIONES BÁSICAS
  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'El carrito no puede estar vacío.' });
  }
  if (!payment_method) {
    return res.status(400).json({ error: 'Se requiere un método de pago.' });
  }

  const pmCode = payment_method.toUpperCase();

  if (pmCode === 'CREDIT' && !customer_id) {
    return res.status(400).json({ error: 'Se requiere un cliente para ventas a crédito.' });
  }

  try {
    await query('BEGIN');

    // --- START: Price Tiering Logic (copied from original) ---
    const processedItems = items.map((item: any) => ({ ...item }));
    const groupedByProduct = processedItems.reduce((acc: any, item: any) => {
      const productId = item.productId;
      if (!acc[productId]) {
        acc[productId] = { totalBaseQty: 0, items: [] };
      }
      acc[productId].totalBaseQty += item.quantity * item.factor;
      acc[productId].items.push(item);
      return acc;
    }, {});

    for (const productId in groupedByProduct) {
      const { totalBaseQty, items: productItems } = groupedByProduct[productId];

      const ruleResult = await query(
        `SELECT price_sale FROM price_tiers
         WHERE product_id = $1 AND min_qty_base <= $2 AND is_active = true
         ORDER BY min_qty_base DESC LIMIT 1`,
        [productId, totalBaseQty]
      );

      if (ruleResult.rows.length > 0) {
        const pricePerBaseUnit = parseFloat(ruleResult.rows[0].price_sale);
        productItems.forEach((item: any) => {
          item.pricePerUnit = pricePerBaseUnit * item.factor;
        });
      }
    }
    const finalTotal = processedItems.reduce((sum: number, item: any) => sum + (item.quantity * item.pricePerUnit), 0);
    if (finalTotal <= 0) {
      await query('ROLLBACK');
      return res.status(400).json({ error: 'El total de la venta debe ser mayor a cero.' });
    }
    // --- END: Price Tiering Logic ---

    // A. Venta
    const saleStatus = pmCode === 'CREDIT' ? 'CREDIT' : 'PAID';
    const saleResult = await query(
      `INSERT INTO sales (store_id, customer_id, total, payment_method, status) 
       VALUES ($1, $2, $3, $4, $5) RETURNING id, folio, created_at`,
      [DEFAULT_STORE_UUID, customer_id || null, finalTotal, pmCode, saleStatus]
    );
    const saleId = saleResult.rows[0].id;

    // B. Lógica de Pago (Crédito vs. Contado)
    if (pmCode === 'CREDIT') {
      // Venta a crédito: actualizar balance y registrar movimiento de crédito
      await query(
        `UPDATE customers SET balance = balance + $1, total_purchases = total_purchases + $1 WHERE id = $2`,
        [finalTotal, customer_id]
      );
      await query(
        `INSERT INTO customer_credit_movements (customer_id, sale_id, movement_type, amount)
         VALUES ($1, $2, 'CREDIT_SALE', $3)`,
        [customer_id, saleId, finalTotal]
      );
    } else {
      // Venta de contado: registrar en tabla de pagos
      const pmResult = await query('SELECT id FROM payment_methods WHERE code = $1', [pmCode]);
      if (pmResult.rows.length === 0) {
        throw new Error(`Método de pago '${pmCode}' no configurado.`);
      }
      const paymentMethodId = pmResult.rows[0].id;

      await query(
        `INSERT INTO payments (sale_id, amount, payment_method_id) 
         VALUES ($1, $2, $3)`,
        [saleId, finalTotal, paymentMethodId]
      );
      
      // Si se asignó un cliente, también se actualiza su total de compras
      if (customer_id) {
        await query(
          `UPDATE customers SET total_purchases = total_purchases + $1 WHERE id = $2`,
          [finalTotal, customer_id]
        );
      }
    }

    // C. Items e Inventario (común para todas las ventas)
    for (const item of processedItems) {
      await query(
        `INSERT INTO sale_items (sale_id, product_presentation_id, qty, unit_price, conversion_factor_snapshot, description_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [saleId, item.presentationId, item.quantity, item.pricePerUnit, item.factor, `${item.productName} - ${item.presentationName}`]
      );
      
      const totalBaseUnits = item.quantity * item.factor;
      await query(
        `INSERT INTO inventory_movements (store_id, product_id, movement_type, qty_base, reference_id)
         VALUES ($1, $2, 'SALE', $3, $4)`,
        [DEFAULT_STORE_UUID, item.productId, totalBaseUnits * -1, saleId]
      );
      await query(
        `INSERT INTO stock (store_id, product_id, qty_base)
         VALUES ($1, $2, $3)
         ON CONFLICT (store_id, product_id) 
         DO UPDATE SET qty_base = stock.qty_base - EXCLUDED.qty_base, updated_at = now()`,
        [DEFAULT_STORE_UUID, item.productId, totalBaseUnits]
      );
    }

    // D. Evento de Sincronización (Outbox)
    await query(
      `INSERT INTO outbox_events (event_type, aggregate_type, aggregate_id, payload)
       VALUES ('SALE_CREATED', 'sale', $1, $2)`,
      [saleId, JSON.stringify({ saleId, total: finalTotal, store_id: DEFAULT_STORE_UUID, status: saleStatus })]
    );

    await query('COMMIT');
    res.json({ success: true, sale: saleResult.rows[0] });
  } catch (err) {
    await query('ROLLBACK');
    console.error("Checkout Transaction Error:", err);
    res.status(500).json({ error: 'Error crítico al procesar la venta. Verifique existencias y conexión local.' });
  }
});

app.get('/api/sales/:id/receipt', async (req, res) => {
  const { id } = req.params;

  try {
    const sale = await query(`
      SELECT 
        s.id,
        s.folio,
        s.created_at,
        s.total,
        s.payment_method,
        st.name AS store_name,
        st.address,
        st.phone
      FROM sales s
      JOIN stores st ON st.id = s.store_id
      WHERE s.id = $1
    `, [id]);

    if (!sale.rows.length) {
      return res.status(404).json({ error: 'Venta no encontrada' });
    }

    const items = await query(`
      SELECT 
        description_snapshot,
        qty,
        unit_price,
        (qty * unit_price) AS subtotal
      FROM sale_items
      WHERE sale_id = $1
    `, [id]);

    const payment = await query(`
      SELECT amount
      FROM payments
      WHERE sale_id = $1
      LIMIT 1
    `, [id]);

    res.json({
      sale: sale.rows[0],
      items: items.rows,
      payment: payment.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error generando ticket' });
  }
});

app.get('/api/sales/history', async (req, res) => {
    const {
        page = 1,
        limit = 20,
        startDate,
        endDate,
        paymentMethods,
        folio,
        customerName,
        minTotal,
        maxTotal,
    } = req.query;

    const pageNumber = parseInt(page as string, 10);
    const limitNumber = parseInt(limit as string, 10);
    const offset = (pageNumber - 1) * limitNumber;
    
    let whereClause = 'WHERE 1=1';
    const params: any[] = [];
    let paramIndex = 1;

    if (startDate) {
        whereClause += ` AND s.created_at >= $${paramIndex++}`;
        params.push(startDate);
    }
    if (endDate) {
        whereClause += ` AND s.created_at <= $${paramIndex++}`;
        params.push(endDate);
    }
    if (paymentMethods) {
        whereClause += ` AND s.payment_method = ANY($${paramIndex++}::text[])`;
        params.push((paymentMethods as string).split(','));
    }
    if (folio) {
        whereClause += ` AND s.folio ILIKE $${paramIndex++}`;
        params.push(`%${folio}%`);
    }
    if (customerName) {
        whereClause += ` AND c.name ILIKE $${paramIndex++}`;
        params.push(`%${customerName}%`);
    }
    if (minTotal) {
        whereClause += ` AND s.total >= $${paramIndex++}`;
        params.push(minTotal);
    }
    if (maxTotal) {
        whereClause += ` AND s.total <= $${paramIndex++}`;
        params.push(maxTotal);
    }

    try {
        const countQuery = `SELECT COUNT(s.id) FROM sales s LEFT JOIN customers c ON s.customer_id = c.id ${whereClause}`;
        const totalResult = await query(countQuery, params);
        const totalRecords = parseInt(totalResult.rows[0].count, 10);

        const salesQuery = `
            SELECT 
                s.id,
                s.folio,
                s.created_at,
                s.total,
                s.payment_method,
                s.status,
                c.name as customer_name
            FROM sales s
            LEFT JOIN customers c ON s.customer_id = c.id
            ${whereClause}
            ORDER BY s.created_at DESC
            LIMIT $${paramIndex++} OFFSET $${paramIndex++}
        `;

        const salesResult = await query(salesQuery, [...params, limitNumber, offset]);

        res.json({
            data: salesResult.rows,
            pagination: {
                totalRecords,
                page: pageNumber,
                limit: limitNumber,
                totalPages: Math.ceil(totalRecords / limitNumber),
            }
        });

    } catch (err) {
        console.error("Error fetching sales history:", err);
        res.status(500).json({ error: 'Error al obtener el historial de ventas.' });
    }
});

/**
 * 4. Admin: Rebuild Search Catalog
 */
app.post('/api/admin/rebuild-search-catalog', async (req, res) => {
  try {
    await query('BEGIN');
    await query('LOCK TABLE search_catalog IN EXCLUSIVE MODE');
    await query('TRUNCATE TABLE search_catalog');
    
    await query(`
      WITH alias_agg AS (
        SELECT
          COALESCE(pa.presentation_id, pp.id) AS presentation_id,
          string_agg(pa.alias_text, ' ' ORDER BY pa.priority DESC) AS aliases_text
        FROM product_presentations pp
        LEFT JOIN product_aliases pa
          ON pa.presentation_id = pp.id OR pa.product_id = pp.product_id
        GROUP BY COALESCE(pa.presentation_id, pp.id)
      ),
      cat AS (
        SELECT
          pp.id AS presentation_id,
          pp.product_id,
          CONCAT_WS(' ',
            p.name,
            COALESCE(pp.presentation_name, ''),
            COALESCE(a.aliases_text, ''),
            COALESCE(pp.barcode, '')
          ) AS searchable_text
        FROM product_presentations pp
        JOIN products p ON p.id = pp.product_id
        LEFT JOIN alias_agg a ON a.presentation_id = pp.id
      )
      INSERT INTO search_catalog (presentation_id, product_id, searchable_text, popularity_score, updated_at)
      SELECT
        presentation_id,
        product_id,
        searchable_text,
        0::numeric AS popularity_score,
        now()
      FROM cat;
    `);

    await query('COMMIT');
    res.json({ success: true, message: 'Motor de búsqueda optimizado con éxito.' });
  } catch (err) {
    await query('ROLLBACK');
    console.error("Rebuild Catalog Error:", err);
    res.status(500).json({ error: 'No se pudo reconstruir el catálogo de búsqueda.' });
  }
});

app.post('/api/admin/update-inventory-schema', async (req, res) => {
  try {
    await query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS stock_min NUMERIC(10, 2) NOT NULL DEFAULT 0.00;
    `);
    await query(`
      ALTER TABLE inventory_movements
      ADD COLUMN IF NOT EXISTS user_id UUID,
      ADD COLUMN IF NOT EXISTS reason TEXT,
      ADD COLUMN IF NOT EXISTS comment TEXT;
    `);
    await query(`
      CREATE TABLE IF NOT EXISTS product_categories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);
    await query(`
      ALTER TABLE products
      ADD COLUMN IF NOT EXISTS category_id UUID REFERENCES product_categories(id);
    `);
    res.json({ success: true, message: 'Inventory schema updated successfully.' });
  } catch (err) {
    console.error("Inventory Schema Update Error:", err);
    res.status(500).json({ error: 'Failed to update inventory schema.' });
  }
});


// --- Parked Sales (Ventas en Espera) ---

/**
 * A) Guardar venta en espera
 * POST /api/parked-sales
 */
app.post('/api/parked-sales', async (req, res) => {
  const { label, cart } = req.body;

  if (!cart || !cart.items || cart.items.length === 0) {
    return res.status(400).json({ error: 'El carrito está vacío y no se puede pausar.' });
  }

  try {
    const result = await query(`
      INSERT INTO parked_sales (store_id, label, cart_snapshot)
      VALUES ($1, $2, $3)
      RETURNING id, label, created_at
    `, [DEFAULT_STORE_UUID, label || null, cart]);

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Error parking sale:", err);
    res.status(500).json({ error: 'Error al guardar la venta en espera' });
  }
});

/**
 * B) Listar ventas en espera
 * GET /api/parked-sales
 */
app.get('/api/parked-sales', async (_, res) => {
  try {
    const result = await query(`
      SELECT id, label, created_at
      FROM parked_sales
      WHERE store_id = $1
      ORDER BY created_at DESC
    `, [DEFAULT_STORE_UUID]);

    res.json(result.rows);
  } catch (err) {
    console.error("Error listing parked sales:", err);
    res.status(500).json({ error: 'Error al obtener ventas en espera' });
  }
});

/**
 * C) Recuperar una venta en espera
 * GET /api/parked-sales/:id
 */
app.get('/api/parked-sales/:id', async (req, res) => {
  try {
    const result = await query(`
      SELECT cart_snapshot
      FROM parked_sales
      WHERE id = $1 AND store_id = $2
    `, [req.params.id, DEFAULT_STORE_UUID]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Venta en espera no encontrada' });
    }

    res.json(result.rows[0]?.cart_snapshot);
  } catch (err) {
    console.error("Error retrieving parked sale:", err);
    res.status(500).json({ error: 'Error al recuperar la venta en espera' });
  }
});

/**
 * D) Eliminar una venta en espera
 * DELETE /api/parked-sales/:id
 */
app.delete('/api/parked-sales/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM parked_sales WHERE id = $1 AND store_id = $2', [req.params.id, DEFAULT_STORE_UUID]);

    if (result.rowCount === 0) {
      // This is not a hard error, maybe it was already deleted by another terminal
      return res.status(404).json({ error: 'Venta en espera no encontrada para eliminar' });
    }
    
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("Error deleting parked sale:", err);
    res.status(500).json({ error: 'Error al eliminar la venta en espera' });
  }
});



app.get('/api/payment-methods', async (_, res) => {
  try {
    const result = await query('SELECT code, name FROM payment_methods WHERE active = true ORDER BY name');
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching payment methods:", err);
    res.status(500).json({ error: 'Error al obtener los métodos de pago' });
  }
});

app.post('/api/customers', async (req, res) => {
  const { name, phone } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'El nombre es requerido' });
  }

  try {
    const result = await query(
      'INSERT INTO customers (name, phone) VALUES ($1, $2) RETURNING *',
      [name, phone || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Error creating customer:", err);
    res.status(500).json({ error: 'Error al crear el cliente' });
  }
});

app.get('/api/customers', async (_, res) => {
  try {
    const result = await query('SELECT id, name, phone, created_at, total_purchases, balance FROM customers ORDER BY name');
    res.json(result.rows);
  } catch (err) {
    console.error("Error fetching customers:", err);
    res.status(500).json({ error: 'Error al obtener los clientes' });
  }
});

app.get('/api/customers/search', async (req, res) => {
  const { q } = req.query;
  if (!q) {
    return res.status(400).json({ error: 'Query is required' });
  }

  try {
    const result = await query(
      `SELECT id, name, phone, balance 
       FROM customers 
       WHERE name ILIKE $1 OR phone ILIKE $1
       ORDER BY name
       LIMIT 10`,
      [`%${q}%`]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("Error searching customers:", err);
    res.status(500).json({ error: 'Error al buscar clientes' });
  }
});



// --- Inventory Endpoints ---



app.get('/api/inventory', async (req, res) => {
    try {
        const result = await query(`
            SELECT
                p.id,
                p.name,
                p.stock_min,
                pc.name as category,
                COALESCE(s.qty_base, 0) as stock_actual,
                CASE
                    WHEN COALESCE(s.qty_base, 0) <= 0 THEN 'Sin stock'
                    WHEN COALESCE(s.qty_base, 0) <= p.stock_min THEN 'Bajo stock'
                    ELSE 'OK'
                END as status
            FROM products p
            LEFT JOIN stock s ON p.id = s.product_id AND s.store_id = $1
            LEFT JOIN product_categories pc ON p.category_id = pc.id
            ORDER BY p.name;
        `, [DEFAULT_STORE_UUID]);

        res.json(result.rows);
    } catch (err) {
        console.error("Error fetching inventory:", err);
        res.status(500).json({ error: 'Error al obtener el inventario.' });
    }
});

app.get('/api/inventory/:productId', async (req, res) => {
    const { productId } = req.params;
    try {
        const productResult = await query(`
            SELECT p.id, p.name, p.base_unit, p.stock_min, pc.name as category, COALESCE(s.qty_base, 0) as stock_actual
            FROM products p
            LEFT JOIN stock s ON p.id = s.product_id AND s.store_id = $1
            LEFT JOIN product_categories pc ON p.category_id = pc.id
            WHERE p.id = $2;
        `, [DEFAULT_STORE_UUID, productId]);

        if (productResult.rows.length === 0) {
            return res.status(404).json({ error: 'Producto no encontrado.' });
        }

        const presentationsResult = await query(`
            SELECT id, presentation_name, price_sale, conversion_factor, barcode
            FROM product_presentations
            WHERE product_id = $1;
        `, [productId]);

        const movementsResult = await query(`
            SELECT id, movement_type, qty_base, reference_id, reason, comment, created_at
            FROM inventory_movements
            WHERE product_id = $1 AND store_id = $2
            ORDER BY created_at DESC;
        `, [productId, DEFAULT_STORE_UUID]);

        res.json({
            product: productResult.rows[0],
            presentations: presentationsResult.rows,
            movements: movementsResult.rows,
        });

    } catch (err) {
        console.error("Error fetching product detail:", err);
        res.status(500).json({ error: 'Error al obtener el detalle del producto.' });
    }
});

app.post('/api/inventory/adjust', async (req, res) => {
    const { productId, quantity, reason, comment, userId } = req.body;

    // Validation
    if (!productId || !quantity || !reason) {
        return res.status(400).json({ error: 'productId, quantity, and reason are required.' });
    }

    const validReasons = ['Merma', 'Consumo interno', 'Ajuste por conteo físico'];
    if (!validReasons.includes(reason)) {
        return res.status(400).json({ error: 'Invalid reason.' });
    }

    const qty = parseFloat(quantity);
    if (isNaN(qty)) {
        return res.status(400).json({ error: 'Invalid quantity.' });
    }

    try {
        await query('BEGIN');

        // 1. Create inventory movement
        await query(
            `INSERT INTO inventory_movements (store_id, product_id, movement_type, qty_base, reason, comment, user_id)
             VALUES ($1, $2, 'ADJUSTMENT', $3, $4, $5, $6);`,
            [DEFAULT_STORE_UUID, productId, qty, reason, comment, userId]
        );

        // 2. Update stock
        await query(
            `INSERT INTO stock (store_id, product_id, qty_base, updated_at)
             VALUES ($1, $2, $3, now())
             ON CONFLICT (store_id, product_id)
             DO UPDATE SET qty_base = stock.qty_base + $3, updated_at = now();`,
            [DEFAULT_STORE_UUID, productId, qty]
        );

        await query('COMMIT');
        res.json({ success: true, message: 'Inventory adjusted successfully.' });
    } catch (err) {
        await query('ROLLBACK');
        console.error("Error adjusting inventory:", err);
        res.status(500).json({ error: 'Error al ajustar el inventario.' });
    }
});

// --- Accounts Receivable Endpoints ---

// POST /api/customers/:id/payments - Add a payment to a customer's account
app.post('/api/customers/:id/payments', async (req, res) => {
    const { id } = req.params;
    const { amount } = req.body;

    if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'El monto del abono debe ser un número positivo.' });
    }

    const paymentAmount = parseFloat(amount);

    try {
        await query('BEGIN');

        // 1. Get current balance
        const customerBalanceResult = await query('SELECT balance FROM customers WHERE id = $1 FOR UPDATE', [id]);
        if (customerBalanceResult.rows.length === 0) {
            await query('ROLLBACK');
            return res.status(404).json({ error: 'Cliente no encontrado.' });
        }
        const currentBalance = parseFloat(customerBalanceResult.rows[0].balance);

        // 2. Validate payment amount
        if (paymentAmount > currentBalance) {
            await query('ROLLBACK');
            return res.status(400).json({ error: 'El monto del abono no puede ser mayor al saldo actual.' });
        }

        // 3. Update customer balance
        const customerResult = await query(
            'UPDATE customers SET balance = balance - $1 WHERE id = $2 RETURNING balance',
            [paymentAmount, id]
        );
        const newBalance = parseFloat(customerResult.rows[0].balance);

        // 4. Log the credit movement
        await query(
            `INSERT INTO customer_credit_movements (customer_id, movement_type, amount)
             VALUES ($1, 'PAYMENT', $2)`,
            [id, -paymentAmount] // Store payments as negative amounts
        );

        // 5. If balance is paid off, update sales status
        if (newBalance <= 0) {
            await query(
                `UPDATE sales SET status = 'PAID' WHERE customer_id = $1 AND status = 'CREDIT'`,
                [id]
            );
        }

        await query('COMMIT');
        res.json({ success: true, new_balance: newBalance });
    } catch (err) {
        await query('ROLLBACK');
        console.error("Error processing customer payment:", err);
        res.status(500).json({ error: 'Error al procesar el abono.' });
    }
});

// GET /api/customers/:id/credit-movements - Get a customer's credit history
app.get('/api/customers/:id/credit-movements', async (req, res) => {
    const { id } = req.params;

    try {
        const movements = await query(
            `SELECT m.id, m.movement_type, m.amount, m.created_at, s.folio as sale_folio
             FROM customer_credit_movements m
             LEFT JOIN sales s ON m.sale_id = s.id
             WHERE m.customer_id = $1
             ORDER BY m.created_at DESC`,
            [id]
        );

        const customer = await query('SELECT id, name, phone, balance FROM customers WHERE id = $1', [id]);

        if (customer.rows.length === 0) {
            return res.status(404).json({ error: 'Cliente no encontrado.' });
        }

        res.json({
            customer: customer.rows[0],
            movements: movements.rows
        });
    } catch (err) {
        console.error("Error fetching credit movements:", err);
        res.status(500).json({ error: 'Error al obtener el historial de crédito.' });
      }
    });
    
    app.get('/api/products/search', async (req, res) => {
        const { q } = req.query;
        if (!q) return res.json([]);
        try {
            const result = await query(
                `SELECT p.id as product_id, p.name as product_name, pp.id as presentation_id, pp.presentation_name, pp.conversion_factor
                 FROM products p
                 JOIN product_presentations pp ON p.id = pp.product_id
                 WHERE p.name ILIKE $1 OR pp.presentation_name ILIKE $1 OR pp.barcode = $2
                 ORDER BY p.name, pp.conversion_factor
                 LIMIT 20`,
                [`%${q}%`, q]
            );
            res.json(result.rows);
        } catch (err: any) {
            res.status(500).json({ error: 'Error searching products', details: err.message });
        }
    });
    
    
    
    // ===================================================================================
    // ========================== PURCHASING MODULE ENDPOINTS ============================
    // ===================================================================================

// --- Supplier Management ---

app.get('/api/suppliers', async (_, res) => {
    try {
        const suppliers = await PurchasingDB.getSuppliers();
        res.json(suppliers);
    } catch (err: any) {
        console.error("Error fetching suppliers:", err);
        res.status(500).json({ error: 'Error al obtener proveedores', details: err.message });
    }
});

app.get('/api/suppliers/:id', async (req, res) => {
    try {
        const supplier = await PurchasingDB.getSupplierById(req.params.id);
        if (!supplier) {
            return res.status(404).json({ error: 'Proveedor no encontrado' });
        }
        res.json(supplier);
    } catch (err: any) {
        console.error("Error fetching supplier:", err);
        res.status(500).json({ error: 'Error al obtener proveedor', details: err.message });
    }
});

app.post('/api/suppliers', async (req, res) => {
    try {
        const newSupplier = await PurchasingDB.createSupplier(req.body);
        res.status(201).json(newSupplier);
    } catch (err: any) {
        console.error("Error creating supplier:", err);
        res.status(500).json({ error: 'Error al crear proveedor', details: err.message });
    }
});

app.put('/api/suppliers/:id', async (req, res) => {
    try {
        const updatedSupplier = await PurchasingDB.updateSupplier(req.params.id, req.body);
        if (!updatedSupplier) {
            return res.status(404).json({ error: 'Proveedor no encontrado' });
        }
        res.json(updatedSupplier);
    } catch (err: any) {
        console.error("Error updating supplier:", err);
        res.status(500).json({ error: 'Error al actualizar proveedor', details: err.message });
    }
});

app.get('/api/suppliers/search', async (req, res) => {
    const { q } = req.query;
    if (!q) return res.json([]);
    try {
        const result = await query(
            "SELECT id, name FROM suppliers WHERE name ILIKE $1 ORDER BY name LIMIT 10",
            [`%${q}%`]
        );
        res.json(result.rows);
    } catch (err: any) {
        res.status(500).json({ error: 'Error searching suppliers', details: err.message });
    }
});


// --- Purchase Management ---

app.get('/api/purchases', async (_, res) => {
    try {
        const purchases = await PurchasingDB.getPurchases();
        res.json(purchases);
    } catch (err: any) {
        console.error("Error fetching purchases:", err);
        res.status(500).json({ error: 'Error al obtener compras', details: err.message });
    }
});

app.get('/api/purchases/:id', async (req, res) => {
    try {
        const purchase = await PurchasingDB.getPurchaseById(req.params.id);
        if (!purchase) {
            return res.status(404).json({ error: 'Compra no encontrada' });
        }
        res.json(purchase);
    } catch (err: any) {
        console.error("Error fetching purchase:", err);
        res.status(500).json({ error: 'Error al obtener compra', details: err.message });
    }
});

app.post('/api/purchases', async (req, res) => {
    try {
        const newPurchase = await PurchasingDB.createPurchase(req.body);
        res.status(201).json(newPurchase);
    } catch (err: any) {
        console.error("Error creating purchase:", err);
        res.status(500).json({ error: 'Error al crear compra', details: err.message });
    }
});

app.put('/api/purchases/:id', async (req, res) => {
    try {
        const updatedPurchase = await PurchasingDB.updatePurchase(req.params.id, req.body);
        res.json(updatedPurchase);
    } catch (err: any) {
        console.error("Error updating purchase:", err);
        res.status(500).json({ error: 'Error al actualizar compra', details: err.message });
    }
});

app.delete('/api/purchases/:id', async (req, res) => {
    try {
        const result = await PurchasingDB.deleteDraftPurchase(req.params.id);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Compra no encontrada o no es un borrador.' });
        }
        res.status(204).send();
    } catch (err: any) {
        console.error("Error deleting purchase:", err);
        res.status(500).json({ error: 'Error al eliminar compra', details: err.message });
    }
});

app.post('/api/purchases/:id/post', async (req, res) => {
    try {
        const postedPurchase = await PurchasingDB.postPurchaseTransaction(req.params.id);
        res.json(postedPurchase);
    } catch (err: any) {
        console.error(`Error posting purchase ${req.params.id}:`, err);
        res.status(500).json({ error: 'Error al aplicar la compra al inventario.', details: err.message });
    }
});


app.listen(PORT, () => {
  console.log(`Papelería Yair POS Server Running on: http://localhost:${PORT}`);
});
