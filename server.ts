import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { query } from './db';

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
const DEFAULT_STORE_UUID = process.env.DEFAULT_STORE_UUID || '00000000-0000-0000-0000-000000000001';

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
  const { items, payment_method, total, customer_id } = req.body;
  
  // VALIDACIONES BÁSICAS
  if (!items || items.length === 0) {
    return res.status(400).json({ error: 'El carrito no puede estar vacío.' });
  }
  if (total <= 0) {
    return res.status(400).json({ error: 'El total de la venta debe ser mayor a cero.' });
  }
  if (!payment_method) {
    return res.status(400).json({ error: 'Se requiere un método de pago.' });
  }

  try {
    // PRE-VALIDACIÓN: El método de pago debe existir en la BD
    const pmCode = payment_method.toUpperCase();
    const pmResult = await query('SELECT id FROM payment_methods WHERE code = $1', [pmCode]);
    if (pmResult.rows.length === 0) {
      return res.status(400).json({ error: `Método de pago '${pmCode}' no configurado en el sistema.` });
    }
    const paymentMethodId = pmResult.rows[0].id;

    await query('BEGIN');
    
    // A. Venta
    const saleResult = await query(
      `INSERT INTO sales (store_id, customer_id, total, payment_method, status) 
       VALUES ($1, $2, $3, $4, 'PAID') RETURNING id, folio, created_at`,
      [DEFAULT_STORE_UUID, customer_id || null, total, pmCode]
    );
    const saleId = saleResult.rows[0].id;

    // B. Pago
    await query(
      `INSERT INTO payments (sale_id, amount, payment_method_id) 
       VALUES ($1, $2, $3)`,
      [saleId, total, paymentMethodId]
    );

    // C. Items e Inventario
    for (const item of items) {
      await query(
        `INSERT INTO sale_items (sale_id, product_presentation_id, qty, unit_price, conversion_factor_snapshot, description_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [saleId, item.presentationId, item.quantity, item.pricePerUnit, item.factor, `${item.productName} - ${item.presentationName}`]
      );
      
      const totalBaseUnits = item.quantity * item.factor;

      // Kardex (Movimiento de salida)
      await query(
        `INSERT INTO inventory_movements (store_id, product_id, movement_type, qty_base, reference_id)
         VALUES ($1, $2, 'SALE', $3, $4)`,
        [DEFAULT_STORE_UUID, item.productId, totalBaseUnits * -1, saleId]
      );

      // Stock por Tienda (Upsert)
      // Requiere CREATE UNIQUE INDEX ux_stock_store_product ON stock(store_id, product_id);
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
       VALUES ('SALE_PAID', 'sale', $1, $2)`,
      [saleId, JSON.stringify({ saleId, total, store_id: DEFAULT_STORE_UUID })]
    );

    await query('COMMIT');
    res.json({ success: true, sale: saleResult.rows[0] });
  } catch (err) {
    await query('ROLLBACK');
    console.error("Checkout Transaction Error:", err);
    res.status(500).json({ error: 'Error crítico al procesar la venta. Verifique existencias y conexión local.' });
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

app.listen(PORT, () => {
  console.log(`PapelControl POS Server Running on: http://localhost:${PORT}`);
});