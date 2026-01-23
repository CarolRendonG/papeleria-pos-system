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
import { DEFAULT_STORE_UUID } from './config.ts';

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
 * 2.5 Calcular precios de cotización con price_tiers
 * POST /api/quotes/calculate-prices
 */
app.post('/api/quotes/calculate-prices', async (req, res) => {
  const { items } = req.body;

  if (!items || items.length === 0) {
    return res.json({ items: [], total: 0 });
  }

  try {
    // Get full product info for each item
    const enrichedItems = await Promise.all(items.map(async (item: any) => {
      const presResult = await query(
        `SELECT pp.id as presentation_id, pp.product_id, pp.price_sale, pp.conversion_factor,
                p.name as product_name, pp.presentation_name
         FROM product_presentations pp
         JOIN products p ON pp.product_id = p.id
         WHERE pp.id = $1`,
        [item.presentationId]
      );

      if (presResult.rows.length === 0) {
        return { ...item, error: 'Producto no encontrado' };
      }

      const pres = presResult.rows[0];
      return {
        ...item,
        productId: pres.product_id,
        productName: pres.product_name,
        presentationName: pres.presentation_name,
        factor: parseFloat(pres.conversion_factor),
        unitPrice: parseFloat(pres.price_sale),
        originalPrice: parseFloat(pres.price_sale),
        total: item.quantity * parseFloat(pres.price_sale)
      };
    }));

    // Group by product and calculate total base units
    const groupedByProduct = enrichedItems.reduce((acc: any, item: any) => {
      if (item.error) return acc;
      const productId = item.productId;
      if (!acc[productId]) {
        acc[productId] = { totalBaseQty: 0, items: [] };
      }
      acc[productId].totalBaseQty += item.quantity * item.factor;
      acc[productId].items.push(item);
      return acc;
    }, {});

    // Apply price tiers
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
          item.unitPrice = pricePerBaseUnit * item.factor;
          item.total = item.quantity * item.unitPrice;
          item.hasTierDiscount = item.unitPrice < item.originalPrice;
        });
      }
    }

    const finalTotal = enrichedItems.reduce((sum: number, item: any) => sum + (item.total || 0), 0);

    res.json({ items: enrichedItems, total: finalTotal });
  } catch (err) {
    console.error("Quote price calculation error:", err);
    res.status(500).json({ error: 'Error calculando precios' });
  }
});

/**
 * 2.6 Cotizaciones en espera (Parked Quotes)
 */

// POST /api/parked-quotes - Guardar cotización
app.post('/api/parked-quotes', async (req, res) => {
  const { label, customerName, items, total } = req.body;

  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'La cotización está vacía' });
  }

  try {
    const result = await query(`
      INSERT INTO parked_sales (store_id, label, cart_snapshot)
      VALUES ($1, $2, $3)
      RETURNING id, label, created_at
    `, [DEFAULT_STORE_UUID, label || `Cotización - ${customerName || 'Sin nombre'}`, {
      type: 'quote',
      customerName,
      items,
      total
    }]);

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error("Error parking quote:", err);
    res.status(500).json({ error: 'Error al guardar la cotización' });
  }
});

// GET /api/parked-quotes - Listar cotizaciones guardadas
app.get('/api/parked-quotes', async (_, res) => {
  try {
    const result = await query(`
      SELECT id, label, cart_snapshot, created_at
      FROM parked_sales
      WHERE store_id = $1 AND cart_snapshot->>'type' = 'quote'
      ORDER BY created_at DESC
    `, [DEFAULT_STORE_UUID]);

    const quotes = result.rows.map(row => ({
      id: row.id,
      label: row.label,
      customerName: row.cart_snapshot?.customerName || '',
      itemCount: row.cart_snapshot?.items?.length || 0,
      total: row.cart_snapshot?.total || 0,
      created_at: row.created_at
    }));

    res.json(quotes);
  } catch (err) {
    console.error("Error listing parked quotes:", err);
    res.status(500).json({ error: 'Error al obtener cotizaciones' });
  }
});

// GET /api/parked-quotes/:id - Recuperar cotización
app.get('/api/parked-quotes/:id', async (req, res) => {
  try {
    const result = await query(`
      SELECT cart_snapshot
      FROM parked_sales
      WHERE id = $1 AND store_id = $2
    `, [req.params.id, DEFAULT_STORE_UUID]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Cotización no encontrada' });
    }

    res.json(result.rows[0]?.cart_snapshot);
  } catch (err) {
    console.error("Error retrieving parked quote:", err);
    res.status(500).json({ error: 'Error al recuperar la cotización' });
  }
});

// DELETE /api/parked-quotes/:id - Eliminar cotización
app.delete('/api/parked-quotes/:id', async (req, res) => {
  try {
    const result = await query('DELETE FROM parked_sales WHERE id = $1 AND store_id = $2', [req.params.id, DEFAULT_STORE_UUID]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Cotización no encontrada' });
    }

    res.status(200).json({ success: true });
  } catch (err) {
    console.error("Error deleting parked quote:", err);
    res.status(500).json({ error: 'Error al eliminar la cotización' });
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

// ===================================================================================
// ========================== DASHBOARD ENDPOINTS ====================================
// ===================================================================================

// GET /api/dashboard/stats - Get today's stats (sales, transactions, critical items)
app.get('/api/dashboard/stats', async (_, res) => {
    try {
        // Today's date range
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // Yesterday for comparison
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        // Today's sales total
        const todaySalesResult = await query(`
            SELECT COALESCE(SUM(total), 0) as total, COUNT(*) as transactions
            FROM sales
            WHERE created_at >= $1 AND created_at < $2
        `, [today.toISOString(), tomorrow.toISOString()]);

        // Yesterday's sales for comparison
        const yesterdaySalesResult = await query(`
            SELECT COALESCE(SUM(total), 0) as total
            FROM sales
            WHERE created_at >= $1 AND created_at < $2
        `, [yesterday.toISOString(), today.toISOString()]);

        const todayTotal = parseFloat(todaySalesResult.rows[0].total) || 0;
        const todayTransactions = parseInt(todaySalesResult.rows[0].transactions) || 0;
        const yesterdayTotal = parseFloat(yesterdaySalesResult.rows[0].total) || 0;

        // Calculate percentage change
        let salesTrend = 0;
        if (yesterdayTotal > 0) {
            salesTrend = ((todayTotal - yesterdayTotal) / yesterdayTotal) * 100;
        }

        // Critical items (products below stock_min)
        const criticalItemsResult = await query(`
            SELECT COUNT(*) as count
            FROM products p
            LEFT JOIN stock s ON p.id = s.product_id AND s.store_id = $1
            WHERE COALESCE(s.qty_base, 0) <= p.stock_min
        `, [DEFAULT_STORE_UUID]);

        const criticalItems = parseInt(criticalItemsResult.rows[0].count) || 0;

        res.json({
            salesToday: todayTotal,
            salesTrend: salesTrend,
            transactions: todayTransactions,
            criticalItems: criticalItems
        });
    } catch (err) {
        console.error("Error fetching dashboard stats:", err);
        res.status(500).json({ error: 'Error al obtener estadísticas del dashboard.' });
    }
});

// GET /api/dashboard/sales-chart - Get sales data for chart
app.get('/api/dashboard/sales-chart', async (req, res) => {
    const { range = 'week', startDate, endDate } = req.query;

    try {
        let dateFilter = '';
        let groupBy = '';
        let dateFormat = '';
        const params: any[] = [];

        const now = new Date();

        if (startDate && endDate) {
            // Custom date range
            dateFilter = 'WHERE s.created_at >= $1 AND s.created_at <= $2';
            params.push(startDate, endDate);
            // Determine grouping based on range span
            const start = new Date(startDate as string);
            const end = new Date(endDate as string);
            const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

            if (daysDiff <= 31) {
                groupBy = "DATE(s.created_at)";
                dateFormat = "TO_CHAR(DATE(s.created_at), 'DD/MM')";
            } else if (daysDiff <= 365) {
                groupBy = "DATE_TRUNC('week', s.created_at)";
                dateFormat = "TO_CHAR(DATE_TRUNC('week', s.created_at), 'DD/MM')";
            } else {
                groupBy = "DATE_TRUNC('month', s.created_at)";
                dateFormat = "TO_CHAR(DATE_TRUNC('month', s.created_at), 'Mon YY')";
            }
        } else if (range === 'week') {
            const weekAgo = new Date(now);
            weekAgo.setDate(weekAgo.getDate() - 7);
            dateFilter = 'WHERE s.created_at >= $1';
            params.push(weekAgo.toISOString());
            groupBy = "DATE(s.created_at)";
            dateFormat = "TO_CHAR(DATE(s.created_at), 'Dy')";
        } else if (range === 'month') {
            const monthAgo = new Date(now);
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            dateFilter = 'WHERE s.created_at >= $1';
            params.push(monthAgo.toISOString());
            groupBy = "DATE(s.created_at)";
            dateFormat = "TO_CHAR(DATE(s.created_at), 'DD/MM')";
        } else if (range === 'year') {
            const yearAgo = new Date(now);
            yearAgo.setFullYear(yearAgo.getFullYear() - 1);
            dateFilter = 'WHERE s.created_at >= $1';
            params.push(yearAgo.toISOString());
            groupBy = "DATE_TRUNC('month', s.created_at)";
            dateFormat = "TO_CHAR(DATE_TRUNC('month', s.created_at), 'Mon')";
        }

        const result = await query(`
            SELECT
                ${dateFormat} as name,
                ${groupBy} as date_group,
                COALESCE(SUM(s.total), 0) as sales
            FROM sales s
            ${dateFilter}
            GROUP BY ${groupBy}
            ORDER BY ${groupBy} ASC
        `, params);

        res.json(result.rows);
    } catch (err) {
        console.error("Error fetching sales chart data:", err);
        res.status(500).json({ error: 'Error al obtener datos del gráfico.' });
    }
});

// GET /api/dashboard/top-products - Get top selling products
app.get('/api/dashboard/top-products', async (req, res) => {
    const { range = 'week', startDate, endDate } = req.query;

    try {
        let dateFilter = '';
        const params: any[] = [];
        const now = new Date();

        if (startDate && endDate) {
            dateFilter = 'AND s.created_at >= $1 AND s.created_at <= $2';
            params.push(startDate, endDate);
        } else if (range === 'week') {
            const weekAgo = new Date(now);
            weekAgo.setDate(weekAgo.getDate() - 7);
            dateFilter = 'AND s.created_at >= $1';
            params.push(weekAgo.toISOString());
        } else if (range === 'month') {
            const monthAgo = new Date(now);
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            dateFilter = 'AND s.created_at >= $1';
            params.push(monthAgo.toISOString());
        } else if (range === 'year') {
            const yearAgo = new Date(now);
            yearAgo.setFullYear(yearAgo.getFullYear() - 1);
            dateFilter = 'AND s.created_at >= $1';
            params.push(yearAgo.toISOString());
        }

        const result = await query(`
            SELECT
                p.name as product_name,
                SUM(si.qty * si.conversion_factor_snapshot) as total_units,
                SUM(si.qty * si.unit_price) as total_revenue
            FROM sale_items si
            JOIN sales s ON si.sale_id = s.id
            JOIN product_presentations pp ON si.product_presentation_id = pp.id
            JOIN products p ON pp.product_id = p.id
            WHERE 1=1 ${dateFilter}
            GROUP BY p.id, p.name
            ORDER BY total_units DESC
            LIMIT 5
        `, params);

        // Calculate percentages relative to top seller
        const products = result.rows;
        const maxUnits = products.length > 0 ? parseFloat(products[0].total_units) : 1;

        const productsWithPercentage = products.map((p: any) => ({
            name: p.product_name,
            units: parseFloat(p.total_units),
            revenue: parseFloat(p.total_revenue),
            percentage: Math.round((parseFloat(p.total_units) / maxUnits) * 100)
        }));

        res.json(productsWithPercentage);
    } catch (err) {
        console.error("Error fetching top products:", err);
        res.status(500).json({ error: 'Error al obtener productos top.' });
    }
});

// GET /api/dashboard/profit-margin - Get products with highest profit margins
app.get('/api/dashboard/profit-margin', async (req, res) => {
    const { range = 'week', startDate, endDate } = req.query;

    try {
        let dateFilter = '';
        const params: any[] = [];
        const now = new Date();

        if (startDate && endDate) {
            dateFilter = 'AND s.created_at >= $1 AND s.created_at <= $2';
            params.push(startDate, endDate);
        } else if (range === 'week') {
            const weekAgo = new Date(now);
            weekAgo.setDate(weekAgo.getDate() - 7);
            dateFilter = 'AND s.created_at >= $1';
            params.push(weekAgo.toISOString());
        } else if (range === 'month') {
            const monthAgo = new Date(now);
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            dateFilter = 'AND s.created_at >= $1';
            params.push(monthAgo.toISOString());
        } else if (range === 'year') {
            const yearAgo = new Date(now);
            yearAgo.setFullYear(yearAgo.getFullYear() - 1);
            dateFilter = 'AND s.created_at >= $1';
            params.push(yearAgo.toISOString());
        }

        // Get products with sales and calculate profit margin
        const result = await query(`
            SELECT
                p.name as product_name,
                p.cost_price,
                MIN(pp.price_sale) as min_price,
                SUM(si.qty * si.conversion_factor_snapshot) as total_units,
                SUM(si.qty * si.unit_price) as total_revenue,
                SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)) as total_cost,
                SUM(si.qty * si.unit_price) - SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)) as total_profit,
                CASE
                    WHEN SUM(si.qty * si.unit_price) > 0
                    THEN ((SUM(si.qty * si.unit_price) - SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0))) / SUM(si.qty * si.unit_price)) * 100
                    ELSE 0
                END as margin_percent
            FROM sale_items si
            JOIN sales s ON si.sale_id = s.id
            JOIN product_presentations pp ON si.product_presentation_id = pp.id
            JOIN products p ON pp.product_id = p.id
            WHERE p.cost_price > 0 ${dateFilter}
            GROUP BY p.id, p.name, p.cost_price
            HAVING SUM(si.qty * si.unit_price) > 0
            ORDER BY margin_percent DESC
            LIMIT 10
        `, params);

        const products = result.rows.map((p: any) => ({
            name: p.product_name,
            costPrice: parseFloat(p.cost_price) || 0,
            minSalePrice: parseFloat(p.min_price) || 0,
            totalUnits: parseFloat(p.total_units) || 0,
            totalRevenue: parseFloat(p.total_revenue) || 0,
            totalCost: parseFloat(p.total_cost) || 0,
            totalProfit: parseFloat(p.total_profit) || 0,
            marginPercent: parseFloat(p.margin_percent) || 0
        }));

        res.json(products);
    } catch (err) {
        console.error("Error fetching profit margin:", err);
        res.status(500).json({ error: 'Error al obtener margen de ganancia.' });
    }
});

// GET /api/dashboard/profit-chart - Get profit over time
app.get('/api/dashboard/profit-chart', async (req, res) => {
    const { range = 'week', startDate, endDate } = req.query;

    try {
        let dateFilter = '';
        let groupBy = '';
        let dateFormat = '';
        const params: any[] = [];

        const now = new Date();

        if (startDate && endDate) {
            dateFilter = 'WHERE s.created_at >= $1 AND s.created_at <= $2';
            params.push(startDate, endDate);
            const start = new Date(startDate as string);
            const end = new Date(endDate as string);
            const daysDiff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

            if (daysDiff <= 31) {
                groupBy = "DATE(s.created_at)";
                dateFormat = "TO_CHAR(DATE(s.created_at), 'DD/MM')";
            } else if (daysDiff <= 365) {
                groupBy = "DATE_TRUNC('week', s.created_at)";
                dateFormat = "TO_CHAR(DATE_TRUNC('week', s.created_at), 'DD/MM')";
            } else {
                groupBy = "DATE_TRUNC('month', s.created_at)";
                dateFormat = "TO_CHAR(DATE_TRUNC('month', s.created_at), 'Mon YY')";
            }
        } else if (range === 'week') {
            const weekAgo = new Date(now);
            weekAgo.setDate(weekAgo.getDate() - 7);
            dateFilter = 'WHERE s.created_at >= $1';
            params.push(weekAgo.toISOString());
            groupBy = "DATE(s.created_at)";
            dateFormat = "TO_CHAR(DATE(s.created_at), 'Dy')";
        } else if (range === 'month') {
            const monthAgo = new Date(now);
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            dateFilter = 'WHERE s.created_at >= $1';
            params.push(monthAgo.toISOString());
            groupBy = "DATE(s.created_at)";
            dateFormat = "TO_CHAR(DATE(s.created_at), 'DD/MM')";
        } else if (range === 'year') {
            const yearAgo = new Date(now);
            yearAgo.setFullYear(yearAgo.getFullYear() - 1);
            dateFilter = 'WHERE s.created_at >= $1';
            params.push(yearAgo.toISOString());
            groupBy = "DATE_TRUNC('month', s.created_at)";
            dateFormat = "TO_CHAR(DATE_TRUNC('month', s.created_at), 'Mon')";
        }

        const result = await query(`
            SELECT
                ${dateFormat} as name,
                ${groupBy} as date_group,
                COALESCE(SUM(si.qty * si.unit_price), 0) as revenue,
                COALESCE(SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)), 0) as cost,
                COALESCE(SUM(si.qty * si.unit_price), 0) - COALESCE(SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)), 0) as profit
            FROM sales s
            JOIN sale_items si ON si.sale_id = s.id
            JOIN product_presentations pp ON si.product_presentation_id = pp.id
            JOIN products p ON pp.product_id = p.id
            ${dateFilter}
            GROUP BY ${groupBy}
            ORDER BY ${groupBy} ASC
        `, params);

        const chartData = result.rows.map((row: any) => ({
            name: row.name,
            revenue: parseFloat(row.revenue) || 0,
            cost: parseFloat(row.cost) || 0,
            profit: parseFloat(row.profit) || 0
        }));

        res.json(chartData);
    } catch (err) {
        console.error("Error fetching profit chart data:", err);
        res.status(500).json({ error: 'Error al obtener datos de utilidad.' });
    }
});

// GET /api/dashboard/profit-summary - Get total profit summary
app.get('/api/dashboard/profit-summary', async (req, res) => {
    const { range = 'week', startDate, endDate } = req.query;

    try {
        let dateFilter = '';
        const params: any[] = [];
        const now = new Date();

        if (startDate && endDate) {
            dateFilter = 'AND s.created_at >= $1 AND s.created_at <= $2';
            params.push(startDate, endDate);
        } else if (range === 'week') {
            const weekAgo = new Date(now);
            weekAgo.setDate(weekAgo.getDate() - 7);
            dateFilter = 'AND s.created_at >= $1';
            params.push(weekAgo.toISOString());
        } else if (range === 'month') {
            const monthAgo = new Date(now);
            monthAgo.setMonth(monthAgo.getMonth() - 1);
            dateFilter = 'AND s.created_at >= $1';
            params.push(monthAgo.toISOString());
        } else if (range === 'year') {
            const yearAgo = new Date(now);
            yearAgo.setFullYear(yearAgo.getFullYear() - 1);
            dateFilter = 'AND s.created_at >= $1';
            params.push(yearAgo.toISOString());
        }

        const result = await query(`
            SELECT
                COALESCE(SUM(si.qty * si.unit_price), 0) as total_revenue,
                COALESCE(SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)), 0) as total_cost,
                COALESCE(SUM(si.qty * si.unit_price), 0) - COALESCE(SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)), 0) as total_profit,
                CASE
                    WHEN COALESCE(SUM(si.qty * si.unit_price), 0) > 0
                    THEN ((COALESCE(SUM(si.qty * si.unit_price), 0) - COALESCE(SUM(si.qty * si.conversion_factor_snapshot * COALESCE(p.cost_price, 0)), 0)) / COALESCE(SUM(si.qty * si.unit_price), 0)) * 100
                    ELSE 0
                END as margin_percent
            FROM sales s
            JOIN sale_items si ON si.sale_id = s.id
            JOIN product_presentations pp ON si.product_presentation_id = pp.id
            JOIN products p ON pp.product_id = p.id
            WHERE 1=1 ${dateFilter}
        `, params);

        const summary = result.rows[0];
        res.json({
            totalRevenue: parseFloat(summary.total_revenue) || 0,
            totalCost: parseFloat(summary.total_cost) || 0,
            totalProfit: parseFloat(summary.total_profit) || 0,
            marginPercent: parseFloat(summary.margin_percent) || 0
        });
    } catch (err) {
        console.error("Error fetching profit summary:", err);
        res.status(500).json({ error: 'Error al obtener resumen de utilidad.' });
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

// POST /api/cart/calculate-prices - Calculate prices with price tiers (for real-time display)
app.post('/api/cart/calculate-prices', async (req, res) => {
  const { items } = req.body;

  if (!items || items.length === 0) {
    return res.json({ items: [], total: 0 });
  }

  try {
    // Clone items to avoid mutation
    const processedItems = items.map((item: any) => ({ ...item }));

    // Group by product to calculate total base quantity per product
    const groupedByProduct = processedItems.reduce((acc: any, item: any) => {
      const productId = item.productId;
      if (!acc[productId]) {
        acc[productId] = { totalBaseQty: 0, items: [] };
      }
      acc[productId].totalBaseQty += item.quantity * item.factor;
      acc[productId].items.push(item);
      return acc;
    }, {});

    // Apply price tiers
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
          item.originalPrice = item.pricePerUnit;
          item.pricePerUnit = pricePerBaseUnit * item.factor;
          item.total = item.quantity * item.pricePerUnit;
          item.hasTierDiscount = item.pricePerUnit < item.originalPrice;
        });
      } else {
        // No tier applies, keep original price
        productItems.forEach((item: any) => {
          item.originalPrice = item.pricePerUnit;
          item.total = item.quantity * item.pricePerUnit;
          item.hasTierDiscount = false;
        });
      }
    }

    const total = processedItems.reduce((sum: number, item: any) => sum + item.total, 0);

    res.json({ items: processedItems, total });
  } catch (err: any) {
    console.error("Error calculating prices:", err);
    res.status(500).json({ error: 'Error al calcular precios', details: err.message });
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
                p.location,
                pc.name as category,
                COALESCE(s.qty_base, 0) as stock_actual,
                CASE
                    WHEN COALESCE(s.qty_base, 0) <= 0 THEN 'Sin stock'
                    WHEN COALESCE(s.qty_base, 0) <= p.stock_min THEN 'Bajo stock'
                    ELSE 'OK'
                END as status,
                COALESCE(
                    array_agg(pp.barcode) FILTER (WHERE pp.barcode IS NOT NULL AND pp.barcode != ''),
                    ARRAY[]::text[]
                ) as barcodes
            FROM products p
            LEFT JOIN stock s ON p.id = s.product_id AND s.store_id = $1
            LEFT JOIN product_categories pc ON p.category_id = pc.id
            LEFT JOIN product_presentations pp ON p.id = pp.product_id AND pp.is_active = true
            GROUP BY p.id, p.name, p.stock_min, p.location, pc.name, s.qty_base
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
            SELECT p.id, p.name, p.base_unit, p.stock_min, p.cost_price, p.location, pc.name as category, COALESCE(s.qty_base, 0) as stock_actual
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
                `SELECT p.id as product_id, p.name as product_name, pp.id as presentation_id, pp.presentation_name, pp.price_sale as price, pp.conversion_factor, pp.barcode
                 FROM products p
                 JOIN product_presentations pp ON p.id = pp.product_id
                 WHERE pp.is_active = true
                   AND (p.name ILIKE $1 OR pp.presentation_name ILIKE $1 OR pp.barcode ILIKE $1)
                 ORDER BY p.name, pp.conversion_factor
                 LIMIT 20`,
                [`%${q}%`]
            );
            res.json(result.rows);
        } catch (err: any) {
            console.error("Error searching products:", err);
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

// Search route MUST be defined before :id route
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


// ===================================================================================
// ========================== PRODUCT MANAGEMENT ENDPOINTS ===========================
// ===================================================================================

// GET /api/presentation-types - Get all presentation types
app.get('/api/presentation-types', async (_, res) => {
    try {
        const result = await query('SELECT id, name, default_factor FROM presentation_types ORDER BY name');
        res.json(result.rows);
    } catch (err: any) {
        console.error("Error fetching presentation types:", err);
        res.status(500).json({ error: 'Error al obtener tipos de presentación', details: err.message });
    }
});

// POST /api/presentation-types - Create new presentation type
app.post('/api/presentation-types', async (req, res) => {
    const { name, default_factor } = req.body;

    if (!name) {
        return res.status(400).json({ error: 'El nombre es requerido' });
    }

    try {
        const result = await query(
            'INSERT INTO presentation_types (name, default_factor) VALUES ($1, $2) RETURNING *',
            [name, default_factor || 1]
        );
        res.status(201).json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') { // Unique violation
            return res.status(400).json({ error: 'Ya existe un tipo de presentación con ese nombre' });
        }
        console.error("Error creating presentation type:", err);
        res.status(500).json({ error: 'Error al crear tipo de presentación', details: err.message });
    }
});

// POST /api/products - Create new product with presentations and initial stock
app.post('/api/products', async (req, res) => {
    const { name, sku, base_unit, cost_price, location, stock_min, initial_stock, category_id, presentations, price_tiers } = req.body;

    // Validations
    if (!name) {
        return res.status(400).json({ error: 'El nombre del producto es requerido' });
    }
    if (!presentations || presentations.length === 0) {
        return res.status(400).json({ error: 'El producto debe tener al menos una presentación' });
    }

    try {
        await query('BEGIN');

        // Generate SKU if not provided
        const productSku = sku || `SKU-${Date.now()}`;

        // 1. Create the product with cost_price and location
        const productResult = await query(
            `INSERT INTO products (name, sku, base_unit, cost_price, location, stock_min, category_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, name, sku, cost_price, location`,
            [name, productSku, base_unit || 'pieza', cost_price || 0, location || null, stock_min || 0, category_id || null]
        );
        const productId = productResult.rows[0].id;

        // 2. Create presentations (without cost - cost is at product level)
        const createdPresentations = [];
        for (const pres of presentations) {
            const presResult = await query(
                `INSERT INTO product_presentations (product_id, presentation_name, price_sale, conversion_factor, barcode)
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING id, presentation_name, price_sale, conversion_factor, barcode`,
                [productId, pres.name, pres.price || 0, pres.factor || 1, pres.barcode || null]
            );
            createdPresentations.push(presResult.rows[0]);
        }

        // 3. Set initial stock if provided
        const stockQty = parseFloat(initial_stock) || 0;
        if (stockQty > 0) {
            // Insert into stock table
            await query(
                `INSERT INTO stock (store_id, product_id, qty_base)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (store_id, product_id)
                 DO UPDATE SET qty_base = $3, updated_at = now()`,
                [DEFAULT_STORE_UUID, productId, stockQty]
            );

            // Register inventory movement
            await query(
                `INSERT INTO inventory_movements (store_id, product_id, movement_type, qty_base, reason)
                 VALUES ($1, $2, 'INITIAL', $3, 'Stock inicial al crear producto')`,
                [DEFAULT_STORE_UUID, productId, stockQty]
            );
        }

        // 4. Add to search catalog for each presentation
        for (const pres of createdPresentations) {
            await query(
                `INSERT INTO search_catalog (presentation_id, product_id, searchable_text)
                 VALUES ($1, $2, $3)`,
                [pres.id, productId, `${name} ${pres.presentation_name} ${pres.barcode || ''}`]
            );
        }

        // 5. Create price tiers if provided
        const createdTiers = [];
        if (price_tiers && price_tiers.length > 0) {
            for (const tier of price_tiers) {
                const tierResult = await query(
                    `INSERT INTO price_tiers (product_id, min_qty_base, price_sale)
                     VALUES ($1, $2, $3) RETURNING id, min_qty_base, price_sale`,
                    [productId, tier.min_qty_base, tier.price_sale]
                );
                createdTiers.push(tierResult.rows[0]);
            }
        }

        await query('COMMIT');

        res.status(201).json({
            success: true,
            product: {
                ...productResult.rows[0],
                presentations: createdPresentations,
                initial_stock: stockQty,
                price_tiers: createdTiers
            }
        });

    } catch (err: any) {
        await query('ROLLBACK');
        if (err.code === '23505') { // Unique violation
            if (err.constraint?.includes('sku')) {
                return res.status(400).json({ error: 'Ya existe un producto con ese SKU' });
            }
            if (err.constraint?.includes('barcode')) {
                return res.status(400).json({ error: 'Ya existe una presentación con ese código de barras' });
            }
        }
        console.error("Error creating product:", err);
        res.status(500).json({ error: 'Error al crear el producto', details: err.message });
    }
});

// GET /api/product-categories - Get product categories
app.get('/api/product-categories', async (_, res) => {
    try {
        const result = await query('SELECT id, name FROM product_categories ORDER BY name');
        res.json(result.rows);
    } catch (err: any) {
        console.error("Error fetching product categories:", err);
        res.status(500).json({ error: 'Error al obtener categorías', details: err.message });
    }
});

// POST /api/product-categories - Create product category
app.post('/api/product-categories', async (req, res) => {
    const { name } = req.body;

    if (!name) {
        return res.status(400).json({ error: 'El nombre es requerido' });
    }

    try {
        const result = await query(
            'INSERT INTO product_categories (name) VALUES ($1) RETURNING *',
            [name]
        );
        res.status(201).json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Ya existe una categoría con ese nombre' });
        }
        console.error("Error creating product category:", err);
        res.status(500).json({ error: 'Error al crear categoría', details: err.message });
    }
});

// ===================================================================================
// ====================== PRODUCT EDITING & PRICE TIERS ENDPOINTS ====================
// ===================================================================================

// PUT /api/products/:id - Update product basic info
app.put('/api/products/:id', async (req, res) => {
    const { id } = req.params;
    const { name, stock_min, cost_price, location, base_unit, category_id } = req.body;

    // Build dynamic query with only provided fields
    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        values.push(name);
    }
    if (stock_min !== undefined) {
        updates.push(`stock_min = $${paramIndex++}`);
        values.push(stock_min);
    }
    if (cost_price !== undefined) {
        updates.push(`cost_price = $${paramIndex++}`);
        values.push(cost_price);
    }
    if (location !== undefined) {
        updates.push(`location = $${paramIndex++}`);
        values.push(location);
    }
    if (base_unit !== undefined) {
        updates.push(`base_unit = $${paramIndex++}`);
        values.push(base_unit);
    }
    if (category_id !== undefined) {
        updates.push(`category_id = $${paramIndex++}`);
        values.push(category_id);
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    values.push(id); // Add id as last parameter

    try {
        const result = await query(
            `UPDATE products SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Producto no encontrado' });
        }

        // Update search catalog if name changed
        if (name !== undefined) {
            await query(
                `UPDATE search_catalog SET searchable_text = CONCAT($1::text, ' ',
                    (SELECT presentation_name FROM product_presentations WHERE id = search_catalog.presentation_id))
                 WHERE product_id = $2`,
                [name, id]
            );
        }

        res.json(result.rows[0]);
    } catch (err: any) {
        console.error("Error updating product:", err);
        res.status(500).json({ error: 'Error al actualizar producto', details: err.message });
    }
});

// PUT /api/products/:id/stock - Adjust stock (sets absolute value)
app.put('/api/products/:id/stock', async (req, res) => {
    const { id } = req.params;
    const { new_stock, reason } = req.body;

    if (new_stock === undefined || new_stock === null) {
        return res.status(400).json({ error: 'Se requiere el nuevo stock' });
    }

    try {
        await query('BEGIN');

        // Get current stock
        const currentResult = await query(
            'SELECT COALESCE(qty_base, 0) as current FROM stock WHERE product_id = $1 AND store_id = $2',
            [id, DEFAULT_STORE_UUID]
        );
        const currentStock = currentResult.rows[0]?.current || 0;
        const difference = parseFloat(new_stock) - parseFloat(currentStock);

        // Update or insert stock
        await query(
            `INSERT INTO stock (store_id, product_id, qty_base, updated_at)
             VALUES ($1, $2, $3, now())
             ON CONFLICT (store_id, product_id)
             DO UPDATE SET qty_base = $3, updated_at = now()`,
            [DEFAULT_STORE_UUID, id, new_stock]
        );

        // Register movement
        if (difference !== 0) {
            await query(
                `INSERT INTO inventory_movements (store_id, product_id, movement_type, qty_base, reason)
                 VALUES ($1, $2, 'ADJUSTMENT', $3, $4)`,
                [DEFAULT_STORE_UUID, id, difference, reason || 'Ajuste manual de inventario']
            );
        }

        await query('COMMIT');
        res.json({ success: true, new_stock: parseFloat(new_stock), difference });
    } catch (err: any) {
        await query('ROLLBACK');
        console.error("Error adjusting stock:", err);
        res.status(500).json({ error: 'Error al ajustar stock', details: err.message });
    }
});

// --- Price Tiers ---

// GET /api/products/:id/price-tiers
app.get('/api/products/:id/price-tiers', async (req, res) => {
    const { id } = req.params;
    try {
        const result = await query(
            `SELECT id, min_qty_base, price_sale, priority, is_active
             FROM price_tiers
             WHERE product_id = $1
             ORDER BY min_qty_base ASC`,
            [id]
        );
        res.json(result.rows);
    } catch (err: any) {
        console.error("Error fetching price tiers:", err);
        res.status(500).json({ error: 'Error al obtener niveles de precio', details: err.message });
    }
});

// POST /api/products/:id/price-tiers
app.post('/api/products/:id/price-tiers', async (req, res) => {
    const { id } = req.params;
    const { min_qty_base, price_sale, priority, is_active } = req.body;

    if (!min_qty_base || !price_sale) {
        return res.status(400).json({ error: 'Se requiere cantidad mínima y precio' });
    }

    try {
        const result = await query(
            `INSERT INTO price_tiers (product_id, min_qty_base, price_sale, priority, is_active)
             VALUES ($1, $2, $3, $4, $5) RETURNING *`,
            [id, min_qty_base, price_sale, priority || 1, is_active !== false]
        );
        res.status(201).json(result.rows[0]);
    } catch (err: any) {
        console.error("Error creating price tier:", err);
        res.status(500).json({ error: 'Error al crear nivel de precio', details: err.message });
    }
});

// PUT /api/price-tiers/:id
app.put('/api/price-tiers/:id', async (req, res) => {
    const { id } = req.params;
    const { min_qty_base, price_sale, priority, is_active } = req.body;

    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (min_qty_base !== undefined) {
        updates.push(`min_qty_base = $${paramIndex++}`);
        values.push(min_qty_base);
    }
    if (price_sale !== undefined) {
        updates.push(`price_sale = $${paramIndex++}`);
        values.push(price_sale);
    }
    if (priority !== undefined) {
        updates.push(`priority = $${paramIndex++}`);
        values.push(priority);
    }
    if (is_active !== undefined) {
        updates.push(`is_active = $${paramIndex++}`);
        values.push(is_active);
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    values.push(id);

    try {
        const result = await query(
            `UPDATE price_tiers SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Nivel de precio no encontrado' });
        }
        res.json(result.rows[0]);
    } catch (err: any) {
        console.error("Error updating price tier:", err);
        res.status(500).json({ error: 'Error al actualizar nivel de precio', details: err.message });
    }
});

// DELETE /api/price-tiers/:id
app.delete('/api/price-tiers/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const result = await query('DELETE FROM price_tiers WHERE id = $1', [id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ error: 'Nivel de precio no encontrado' });
        }
        res.status(204).send();
    } catch (err: any) {
        console.error("Error deleting price tier:", err);
        res.status(500).json({ error: 'Error al eliminar nivel de precio', details: err.message });
    }
});

// --- Presentations ---

// PUT /api/presentations/:id
app.put('/api/presentations/:id', async (req, res) => {
    const { id } = req.params;
    const { presentation_name, price_sale, cost_price, conversion_factor, barcode } = req.body;

    const updates: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (presentation_name !== undefined) {
        updates.push(`presentation_name = $${paramIndex++}`);
        values.push(presentation_name);
    }
    if (price_sale !== undefined) {
        updates.push(`price_sale = $${paramIndex++}`);
        values.push(price_sale);
    }
    if (cost_price !== undefined) {
        updates.push(`cost_price = $${paramIndex++}`);
        values.push(cost_price);
    }
    if (conversion_factor !== undefined) {
        updates.push(`conversion_factor = $${paramIndex++}`);
        values.push(conversion_factor);
    }
    if (barcode !== undefined) {
        updates.push(`barcode = $${paramIndex++}`);
        values.push(barcode);
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'No hay campos para actualizar' });
    }

    values.push(id);

    try {
        const result = await query(
            `UPDATE product_presentations SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Presentación no encontrada' });
        }

        // Update search catalog
        const pres = result.rows[0];
        await query(
            `UPDATE search_catalog SET searchable_text = CONCAT(
                (SELECT name FROM products WHERE id = $1), ' ', $2::text, ' ', COALESCE($3::text, ''))
             WHERE presentation_id = $4`,
            [pres.product_id, pres.presentation_name, pres.barcode, id]
        );

        res.json(result.rows[0]);
    } catch (err: any) {
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Ya existe una presentación con ese código de barras' });
        }
        console.error("Error updating presentation:", err);
        res.status(500).json({ error: 'Error al actualizar presentación', details: err.message });
    }
});

// POST /api/products/:id/presentations
app.post('/api/products/:id/presentations', async (req, res) => {
    const { id } = req.params;
    const { presentation_name, price_sale, cost_price, conversion_factor, barcode } = req.body;

    if (!presentation_name) {
        return res.status(400).json({ error: 'Se requiere nombre de presentación' });
    }

    try {
        await query('BEGIN');

        const result = await query(
            `INSERT INTO product_presentations (product_id, presentation_name, price_sale, cost_price, conversion_factor, barcode)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [id, presentation_name, price_sale || 0, cost_price || 0, conversion_factor || 1, barcode || null]
        );

        const pres = result.rows[0];

        // Add to search catalog
        const productName = await query('SELECT name FROM products WHERE id = $1', [id]);
        await query(
            `INSERT INTO search_catalog (presentation_id, product_id, searchable_text)
             VALUES ($1, $2, $3)`,
            [pres.id, id, `${productName.rows[0]?.name || ''} ${pres.presentation_name} ${pres.barcode || ''}`]
        );

        await query('COMMIT');
        res.status(201).json(pres);
    } catch (err: any) {
        await query('ROLLBACK');
        if (err.code === '23505') {
            return res.status(400).json({ error: 'Ya existe una presentación con ese código de barras' });
        }
        console.error("Error creating presentation:", err);
        res.status(500).json({ error: 'Error al crear presentación', details: err.message });
    }
});

// DELETE /api/presentations/:id
app.delete('/api/presentations/:id', async (req, res) => {
    const { id } = req.params;
    try {
        await query('BEGIN');

        // Delete from search catalog first
        await query('DELETE FROM search_catalog WHERE presentation_id = $1', [id]);

        // Delete presentation
        const result = await query('DELETE FROM product_presentations WHERE id = $1', [id]);

        if (result.rowCount === 0) {
            await query('ROLLBACK');
            return res.status(404).json({ error: 'Presentación no encontrada' });
        }

        await query('COMMIT');
        res.status(204).send();
    } catch (err: any) {
        await query('ROLLBACK');
        console.error("Error deleting presentation:", err);
        res.status(500).json({ error: 'Error al eliminar presentación', details: err.message });
    }
});

app.listen(PORT, () => {
  console.log(`Papelería Yair POS Server Running on: http://localhost:${PORT}`);
});
