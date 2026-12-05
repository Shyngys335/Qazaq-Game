const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL не задан. Добавьте строку подключения Neon в переменные окружения.');
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});
pool.on('error', err => console.error('Ошибка пула PostgreSQL:', err.message));

const sql = {
  Int: 'INTEGER', MAX: -1,
  NVarChar: () => 'TEXT',
  VarChar: () => 'TEXT',
  async connect() {
    return {
      request() {
        const values = {};
        return {
          input(name, type, value) {
            if (arguments.length === 2) value = type;
            values[name] = value;
            return this;
          },
          async query(statement) {
            const rowCountOnly = /SELECT\s+@@ROWCOUNT\s+AS\s+AffectedRows/i.test(statement);
            let query = statement
              .replace(/;\s*SELECT\s+@@ROWCOUNT\s+AS\s+AffectedRows\s*;?/i, '')
              .replace(/N'((?:''|[^'])*)'/g, "'$1'")
              .replace(/SYSDATETIME\(\)|GETDATE\(\)/gi, 'NOW()');
            const params = [];
            query = query.replace(/@([A-Za-z_][A-Za-z0-9_]*)/g, (_, key) => {
              if (!(key in values)) throw new Error('Не найден SQL-параметр: ' + key);
              let index = params.indexOf(values[key]);
              // Keep named parameters distinct even if values happen to match.
              const keys = Object.keys(values);
              index = keys.indexOf(key);
              params[index] = values[key];
              return '$' + (index + 1);
            });
            query = query.replace(/;\s*$/,'');
            query = query.replace(/;\s*(?=SELECT|UPDATE|INSERT|DELETE)/i, ';');
            if (/OUTPUT\s+INSERTED\.\*/i.test(query)) query = query.replace(/OUTPUT\s+INSERTED\.\*/i, '').replace(/(VALUES\s*\([\s\S]*?\))\s*$/i, '$1 RETURNING *');
            const result = await pool.query(query, params);
            if (rowCountOnly) return { recordset: [{ AffectedRows: result.rowCount }] };
            const rows = (result.rows || []).map(row => {
              const mapped = {};
              const aliases = { userid:'UserID', username:'Username', email:'Email', passwordhash:'PasswordHash',
                createdat:'CreatedAt', role:'Role', gameid:'GameID', gamename:'GameName',
                description:'Description', imagepath:'ImagePath', feedbackid:'FeedbackID',
                message:'Message', status:'Status', lastupdated:'LastUpdated', progressid:'ProgressID', userscount:'UsersCount', gamescount:'GamesCount', feedbackcount:'FeedbackCount', affectedrows:'AffectedRows' };
              for (const [key, value] of Object.entries(row)) mapped[aliases[key.toLowerCase()] || key] = value;
              return mapped;
            });
            return { recordset: rows, rowsAffected: [result.rowCount], recordsets: [rows] };
          }
        };
      }
    };
  },
  async close() { await pool.end(); }
};
module.exports = sql;
