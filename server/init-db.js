const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Local setup: load project-root .env.local. On Render, DATABASE_URL is
// supplied through the service environment and dotenv will leave it intact.
dotenv.config({ path: path.resolve(__dirname, '..', '.env.local') });
dotenv.config();

const { Pool } = require('pg');

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL не задан. Проверьте Neon env pull или переменные Render.');
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 15000
  });

  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(schema);
    console.log('Схема QAZAQ GAME успешно создана/проверена в PostgreSQL.');
  } finally {
    await pool.end();
  }
}

main().catch(error => {
  console.error('Не удалось инициализировать базу:', error.message);
  process.exitCode = 1;
});
