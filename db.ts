import pkg from 'pg';
const { Pool } = pkg;

/**
 * Configuración para PostgreSQL local (Optimizado para Windows)
 */
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'papelcontrol_db',
  password: process.env.DB_PASSWORD || '',
  port: Number(process.env.DB_PORT || 5432),
  max: 20,
  idleTimeoutMillis: 30000,
  // Aumentamos el timeout para evitar fallos por latencia de arranque en servicios de Windows
  connectionTimeoutMillis: 5000,
});

/**
 * Manejador de errores inesperados del pool.
 * Evita que el backend se detenga si la conexión se pierde temporalmente.
 */
pool.on('error', (err) => {
  console.error('CRITICAL: Unexpected PG pool error:', err);
});

export const query = (text: string, params?: any[]) => pool.query(text, params);

export default pool;