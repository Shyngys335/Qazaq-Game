
const sql = require('mssql/msnodesqlv8');

const config = {
    connectionString:
        'Driver={ODBC Driver 18 for SQL Server};' +
        'Server=DESKTOP-9K52774;' +
        'Database=QAZAQ_GAME;' +
        'Trusted_Connection=Yes;' +
        'TrustServerCertificate=Yes;'
};

async function connectDB() {
    try {
        const pool = await sql.connect(config);

        console.log('Подключение успешно!');

        const result = await pool.request().query(
            'SELECT DB_NAME() AS DatabaseName'
        );

        console.log('База данных:', result.recordset[0].DatabaseName);

        await pool.close();
    } catch (err) {
        console.error('Ошибка подключения:', err.message);
    }
}

connectDB();
