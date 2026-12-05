
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const cors = require('cors');
const sql = require('mssql/msnodesqlv8');
const bcrypt = require('bcrypt');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

// Загрузка изображений к обращениям пользователей.
const feedbackUploadDir = path.join(__dirname, '..', 'uploads', 'feedback');
fs.mkdirSync(feedbackUploadDir, { recursive: true });

const feedbackStorage = multer.diskStorage({
    destination: (req, file, callback) => callback(null, feedbackUploadDir),
    filename: (req, file, callback) => {
        const extension = file.mimetype === 'image/png' ? '.png' : '.jpg';
        callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`);
    }
});

const feedbackUpload = multer({
    storage: feedbackStorage,
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
        if (!['image/jpeg', 'image/png'].includes(file.mimetype)) {
            return callback(new Error('Разрешены только изображения JPG и PNG'));
        }
        callback(null, true);
    }
});

// Загрузка обложек игр из панели управления.
const gameUploadDir = path.join(__dirname, '..', 'uploads', 'games');
fs.mkdirSync(gameUploadDir, { recursive: true });
const gameStorage = multer.diskStorage({
    destination: (req, file, callback) => callback(null, gameUploadDir),
    filename: (req, file, callback) => {
        const extension = file.mimetype === 'image/png' ? '.png' : '.jpg';
        callback(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`);
    }
});
const gameUpload = multer({
    storage: gameStorage,
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, callback) => {
        if (!['image/jpeg', 'image/png'].includes(file.mimetype)) {
            return callback(new Error('Разрешены только изображения JPG и PNG'));
        }
        callback(null, true);
    }
});

// =========================
// НАСТРОЙКИ СЕРВЕРА
// =========================

app.use(cors({
    origin: 'http://localhost:3000',
    credentials: true
}));

app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET || 'change-this-session-secret-before-deployment',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 24
    }
}));

app.use(express.static(path.join(__dirname, '..')));

// =========================
// ПОДКЛЮЧЕНИЕ SQL SERVER
// =========================

const config = {
    connectionString:
        `Driver={${process.env.DB_DRIVER || 'ODBC Driver 18 for SQL Server'}};` +
        `Server=${process.env.DB_SERVER};` +
        `Database=${process.env.DB_NAME};` +
        'Trusted_Connection=Yes;' +
        'TrustServerCertificate=Yes;'
};

// =========================
// ГЛАВНАЯ СТРАНИЦА
// =========================

app.get('/', (req, res) => {
    res.send('QAZAQ GAME: сервер работает!');
});

// =========================
// СПИСОК ИГР
// =========================

app.get('/api/games', async (req, res) => {
    try {
        const pool = await sql.connect(config);

        const result = await pool.request().query(`
            SELECT GameID, GameName, Description, ImagePath
            FROM Games
        `);

        return res.json(result.recordset);
    } catch (err) {
        console.error('Ошибка получения игр:', err);

        return res.status(500).json({
            error: 'Не удалось получить список игр'
        });
    }
});

// =========================
// ПОЛУЧЕНИЕ ИГРЫ ПО ID
// =========================

app.get('/api/games/:id', async (req, res) => {
    try {
        const gameId = Number(req.params.id);

        if (!Number.isInteger(gameId) || gameId <= 0) {
            return res.status(400).json({
                error: 'Некорректный ID игры'
            });
        }

        const pool = await sql.connect(config);

        const result = await pool.request()
            .input('gameId', sql.Int, gameId)
            .query(`
                SELECT GameID, GameName, Description, ImagePath
                FROM Games
                WHERE GameID = @gameId
            `);

        if (result.recordset.length === 0) {
            return res.status(404).json({
                error: 'Игра не найдена'
            });
        }

        return res.json(result.recordset[0]);

    } catch (err) {
        console.error('Ошибка получения игры:', err);

        return res.status(500).json({
            error: 'Не удалось получить игру'
        });
    }
});


// =========================
// РЕГИСТРАЦИЯ
// =========================

app.post('/api/register', async (req, res) => {
    const { username, email, password } = req.body;

    if (
        typeof username !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        !username.trim() ||
        !email.trim() ||
        !password
    ) {
        return res.status(400).json({
            error: 'Заполните все поля'
        });
    }

    if (password.length < 8) {
        return res.status(400).json({
            error: 'Пароль должен содержать не менее 8 символов'
        });
    }

    try {
        const passwordHash = await bcrypt.hash(password, 12);
        const pool = await sql.connect(config);

        await pool.request()
            .input('username', sql.NVarChar(50), username.trim())
            .input('email', sql.NVarChar(100), email.trim())
            .input('passwordHash', sql.NVarChar(255), passwordHash)
            .query(`
                INSERT INTO Users (Username, Email, PasswordHash)
                VALUES (@username, @email, @passwordHash)
            `);

        return res.status(201).json({
            message: 'Регистрация прошла успешно'
        });
    } catch (err) {
        if (err.number === 2627 || err.number === 2601) {
            return res.status(409).json({
                error: 'Этот email уже зарегистрирован'
            });
        }

        console.error('Ошибка регистрации:', err);

        return res.status(500).json({
            error: 'Ошибка при регистрации'
        });
    }
});

// =========================
// АВТОРИЗАЦИЯ
// =========================

app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;

    if (
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        !email.trim() ||
        !password
    ) {
        return res.status(400).json({
            error: 'Введите email и пароль'
        });
    }

    try {
        const pool = await sql.connect(config);

        const result = await pool.request()
            .input('email', sql.NVarChar(100), email.trim())
            .query(`
                SELECT *
                FROM Users
                WHERE Email = @email
            `);

        if (result.recordset.length === 0) {
            return res.status(401).json({
                error: 'Неверный email или пароль'
            });
        }

        const user = result.recordset[0];

        const passwordIsValid = await bcrypt.compare(
            password,
            user.PasswordHash
        );

        if (!passwordIsValid) {
            return res.status(401).json({
                error: 'Неверный email или пароль'
            });
        }

        // Сохраняем ID пользователя в сессии
        req.session.userId = user.UserID;

        // Не отправляем хеш пароля браузеру
        const { PasswordHash, ...safeUser } = user;

        return req.session.save(err => {
            if (err) {
                console.error('Ошибка сохранения сессии:', err);

                return res.status(500).json({
                    error: 'Не удалось сохранить сессию'
                });
            }

            return res.json({
                message: 'Вход выполнен успешно',
                user: safeUser
            });
        });
    } catch (err) {
        console.error('Ошибка авторизации:', err);

        return res.status(500).json({
            error: 'Ошибка при авторизации'
        });
    }
});

// =========================
// ДАННЫЕ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ
// =========================

app.get('/api/me', async (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({
            error: 'Вы не авторизованы'
        });
    }

    try {
        const pool = await sql.connect(config);

        const result = await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .query(`
                SELECT UserID, Username, Email, CreatedAt, Role
                FROM Users
                WHERE UserID = @userId
            `);

        if (result.recordset.length === 0) {
            return req.session.destroy(err => {
                if (err) {
                    console.error('Ошибка удаления сессии:', err);
                }

                return res.status(401).json({
                    error: 'Пользователь не найден'
                });
            });
        }

        const user = result.recordset[0];

        return res.json({
            userId: user.UserID,
            username: user.Username,
            email: user.Email,
            createdAt: user.CreatedAt,
            role: user.Role
        });
    } catch (err) {
        console.error('Ошибка получения профиля:', err);

        if (res.headersSent) {
            return;
        }

        return res.status(500).json({
            error: 'Ошибка получения профиля'
        });
    }
});

// =========================
// ПРОВЕРКА ПРАВ ВЛАДЕЛЬЦА
// =========================

async function requireOwner(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({
            error: 'Необходимо войти в аккаунт'
        });
    }

    try {
        const pool = await sql.connect(config);

        const result = await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .query(`
                SELECT Role
                FROM Users
                WHERE UserID = @userId
            `);

        if (
            result.recordset.length === 0 ||
            result.recordset[0].Role !== 'Owner'
        ) {
            return res.status(403).json({
                error: 'Доступ разрешён только владельцу сайта'
            });
        }

        return next();
    } catch (err) {
        console.error('Ошибка проверки прав владельца:', err);

        return res.status(500).json({
            error: 'Ошибка проверки прав доступа'
        });
    }
}


// Администратор или владелец может управлять играми и отзывами.
async function requireStaff(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Необходимо войти в аккаунт' });
    }
    try {
        const pool = await sql.connect(config);
        const result = await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .query('SELECT Role FROM Users WHERE UserID = @userId');
        const role = result.recordset[0]?.Role;
        if (!['Owner', 'Admin'].includes(role)) {
            return res.status(403).json({ error: 'Недостаточно прав доступа' });
        }
        req.userRole = role;
        return next();
    } catch (err) {
        console.error('Ошибка проверки прав:', err);
        return res.status(500).json({ error: 'Ошибка проверки прав доступа' });
    }
}

// =========================
// ПРЕДЛОЖЕНИЯ ТЕКУЩЕГО ПОЛЬЗОВАТЕЛЯ
// =========================

app.get('/api/my-feedback', async (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Необходимо войти в аккаунт' });
    }

    try {
        const pool = await sql.connect(config);
        const result = await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .query(`
                SELECT
                    FeedbackID,
                    Message,
                    ImagePath,
                    CreatedAt,
                    COALESCE(NULLIF(LTRIM(RTRIM(Status)), ''), N'На рассмотрении') AS Status
                FROM Feedback
                WHERE UserID = @userId
                ORDER BY CreatedAt DESC
            `);

        return res.json(result.recordset);
    } catch (err) {
        console.error('Ошибка получения предложений пользователя:', err);
        return res.status(500).json({ error: 'Не удалось загрузить предложения' });
    }
});

// =========================
// ПОЛУЧЕНИЕ ОТЗЫВОВ
// ТОЛЬКО ДЛЯ ВЛАДЕЛЬЦА
// =========================

app.get('/api/feedback', requireStaff, async (req, res) => {
    try {
        const pool = await sql.connect(config);

        const result = await pool.request().query(`
            SELECT
                f.FeedbackID,
                f.UserID,
                u.Username,
                f.Message,
                f.ImagePath,
                f.CreatedAt,
                f.Status
            FROM Feedback f
            LEFT JOIN Users u ON u.UserID = f.UserID
            ORDER BY f.CreatedAt DESC
        `);

        return res.json(result.recordset);
    } catch (err) {
        console.error('Ошибка получения отзывов:', err);

        return res.status(500).json({
            error: 'Не удалось загрузить отзывы'
        });
    }
});

// =========================
// ИЗМЕНЕНИЕ СТАТУСА ОТЗЫВА
// ТОЛЬКО ДЛЯ ВЛАДЕЛЬЦА
// =========================

app.patch('/api/feedback/:id/status', requireStaff, async (req, res) => {
    const feedbackId = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(feedbackId) || feedbackId <= 0) {
        return res.status(400).json({
            error: 'Некорректный ID отзыва'
        });
    }

    if (!['Одобрено', 'Отклонено', 'На рассмотрении'].includes(status)) {
        return res.status(400).json({
            error: 'Недопустимый статус'
        });
    }

    try {
        const pool = await sql.connect(config);

        const result = await pool.request()
            .input('feedbackId', sql.Int, feedbackId)
            .input('status', sql.NVarChar(20), status)
            .query(`
                UPDATE Feedback
                SET Status = @status
                WHERE FeedbackID = @feedbackId;

                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (
            !result.recordset.length ||
            result.recordset[0].AffectedRows === 0
        ) {
            return res.status(404).json({
                error: 'Отзыв не найден'
            });
        }

        return res.json({
            message: 'Статус отзыва обновлён',
            status
        });
    } catch (err) {
        console.error('Ошибка изменения статуса отзыва:', err);

        return res.status(500).json({
            error: 'Не удалось изменить статус отзыва'
        });
    }
});

// =========================
// ВЫХОД ИЗ АККАУНТА
// =========================

app.post('/api/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            console.error('Ошибка выхода:', err);

            return res.status(500).json({
                error: 'Не удалось выйти из аккаунта'
            });
        }

        res.clearCookie('connect.sid');

        return res.json({
            message: 'Вы вышли из аккаунта'
        });
    });
});

// =========================
// ОТПРАВКА ОБРАТНОЙ СВЯЗИ
// =========================

app.post('/api/feedback', (req, res, next) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Сначала войдите в аккаунт' });
    }
    next();
}, feedbackUpload.single('image'), async (req, res) => {
    const message = req.body.message;
    const subject = typeof req.body.subject === 'string' ? req.body.subject.trim() : '';
    const type = typeof req.body.type === 'string' ? req.body.type.trim() : 'Предложение';

    if (
        typeof message !== 'string' ||
        !message.trim() ||
        message.trim().length > 5000
    ) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({
            error: 'Введите сообщение длиной до 5000 символов'
        });
    }

    const fullMessage = [
        type ? `Тип: ${type}` : '',
        subject ? `Тема: ${subject}` : '',
        message.trim()
    ].filter(Boolean).join('\n');

    try {
        const pool = await sql.connect(config);
        const imagePath = req.file ? `/uploads/feedback/${req.file.filename}` : null;

        await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .input('message', sql.NVarChar(sql.MAX), fullMessage)
            .input('imagePath', sql.NVarChar(500), imagePath)
            .query(`
                INSERT INTO Feedback
                    (UserID, Message, ImagePath, CreatedAt, Status)
                VALUES
                    (@userId, @message, @imagePath, SYSDATETIME(), N'На рассмотрении')
            `);

        return res.status(201).json({
            message: 'Обращение с фотографией отправлено на рассмотрение'
        });
    } catch (err) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error('Ошибка отправки отзыва:', err);
        return res.status(500).json({
            error: 'Не удалось сохранить обращение'
        });
    }
});

// ДОБАВЛЕНИЕ НОВОЙ ИГРЫ
// =========================

app.post('/api/games', requireStaff, gameUpload.single('image'), async (req, res) => {
    const { gameName, description } = req.body;
    if (typeof gameName !== 'string' || !gameName.trim()) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'Введите название игры' });
    }
    try {
        const pool = await sql.connect(config);
        const imagePath = req.file ? `/uploads/games/${req.file.filename}` : null;
        const result = await pool.request()
            .input('gameName', sql.NVarChar(100), gameName.trim())
            .input('description', sql.NVarChar(sql.MAX), description || null)
            .input('imagePath', sql.NVarChar(500), imagePath)
            .query(`
                INSERT INTO Games (GameName, Description, ImagePath)
                OUTPUT INSERTED.*
                VALUES (@gameName, @description, @imagePath)
            `);
        return res.status(201).json(result.recordset[0]);
    } catch (err) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error('Ошибка добавления игры:', err);
        return res.status(500).json({ error: 'Не удалось добавить игру' });
    }
});

// =========================
// УДАЛЕНИЕ ИГРЫ ПО ID
// =========================

app.delete('/api/games/:id', requireStaff, async (req, res) => {
    try {
        const gameId = Number(req.params.id);

        if (!Number.isInteger(gameId) || gameId <= 0) {
            return res.status(400).json({
                error: 'Некорректный ID игры'
            });
        }

        const pool = await sql.connect(config);

        const result = await pool.request()
            .input('gameId', sql.Int, gameId)
            .query(`
                DELETE FROM Games
                WHERE GameID = @gameId;

                SELECT @@ROWCOUNT AS AffectedRows;
            `);

        if (result.recordset[0].AffectedRows === 0) {
            return res.status(404).json({
                error: 'Игра не найдена'
            });
        }

        return res.json({
            message: 'Игра успешно удалена'
        });

    } catch (err) {
        console.error('Ошибка удаления игры:', err);

        return res.status(500).json({
            error: 'Не удалось удалить игру'
        });
    }
});


// =========================
// АДМИН-ПАНЕЛЬ
// =========================

app.get('/api/admin/me', requireStaff, async (req, res) => {
    return res.json({ role: req.userRole });
});

app.get('/api/admin/stats', requireStaff, async (req, res) => {
    try {
        const pool = await sql.connect(config);
        const result = await pool.request().query(`
            SELECT
                (SELECT COUNT(*) FROM Users) AS UsersCount,
                (SELECT COUNT(*) FROM Games) AS GamesCount,
                (SELECT COUNT(*) FROM Feedback) AS FeedbackCount
        `);
        return res.json(result.recordset[0]);
    } catch (err) {
        console.error('Ошибка статистики:', err);
        return res.status(500).json({ error: 'Не удалось загрузить статистику' });
    }
});

// Список пользователей и назначение ролей доступны только владельцу.
app.get('/api/admin/users', requireStaff, async (req, res) => {
    try {
        const pool = await sql.connect(config);
        const result = await pool.request().query(`
            SELECT UserID, Username, Email, CreatedAt, Role
            FROM Users
            ORDER BY UserID
        `);
        return res.json(result.recordset);
    } catch (err) {
        console.error('Ошибка списка пользователей:', err);
        return res.status(500).json({ error: 'Не удалось загрузить пользователей' });
    }
});

app.patch('/api/admin/users/:id/role', requireOwner, async (req, res) => {
    const userId = Number(req.params.id);
    const { role } = req.body;
    if (!Number.isInteger(userId) || userId <= 0 ||
        !['User', 'Admin'].includes(role)) {
        return res.status(400).json({ error: 'Некорректные данные пользователя или роли' });
    }
    if (userId === req.session.userId) {
        return res.status(400).json({ error: 'Нельзя изменить собственную роль' });
    }
    try {
        const pool = await sql.connect(config);
        const target = await pool.request()
            .input('userId', sql.Int, userId)
            .query('SELECT Role FROM Users WHERE UserID = @userId');
        if (!target.recordset.length) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        if (target.recordset[0].Role === 'Owner') {
            return res.status(403).json({ error: 'Нельзя изменить роль владельца' });
        }
        await pool.request()
            .input('userId', sql.Int, userId)
            .input('role', sql.NVarChar(20), role)
            .query('UPDATE Users SET Role = @role WHERE UserID = @userId');
        return res.json({ message: 'Роль пользователя обновлена' });
    } catch (err) {
        console.error('Ошибка изменения роли:', err);
        return res.status(500).json({ error: 'Не удалось изменить роль' });
    }
});

// Редактирование игры.
app.put('/api/games/:id', requireStaff, gameUpload.single('image'), async (req, res) => {
    const gameId = Number(req.params.id);
    const { gameName, description } = req.body;
    if (!Number.isInteger(gameId) || gameId <= 0 ||
        typeof gameName !== 'string' || !gameName.trim()) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: 'Проверьте ID и название игры' });
    }
    try {
        const pool = await sql.connect(config);
        const old = await pool.request()
            .input('gameId', sql.Int, gameId)
            .query('SELECT ImagePath FROM Games WHERE GameID = @gameId');
        if (!old.recordset.length) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(404).json({ error: 'Игра не найдена' });
        }
        const imagePath = req.file
            ? `/uploads/games/${req.file.filename}`
            : old.recordset[0].ImagePath;
        const result = await pool.request()
            .input('gameId', sql.Int, gameId)
            .input('gameName', sql.NVarChar(100), gameName.trim())
            .input('description', sql.NVarChar(sql.MAX), description || null)
            .input('imagePath', sql.NVarChar(500), imagePath || null)
            .query(`
                UPDATE Games
                SET GameName = @gameName,
                    Description = @description,
                    ImagePath = @imagePath
                WHERE GameID = @gameId;
                SELECT @@ROWCOUNT AS AffectedRows;
            `);
        if (!result.recordset[0]?.AffectedRows) {
            if (req.file) fs.unlink(req.file.path, () => {});
            return res.status(404).json({ error: 'Игра не найдена' });
        }
        return res.json({ message: 'Игра обновлена', imagePath });
    } catch (err) {
        if (req.file) fs.unlink(req.file.path, () => {});
        console.error('Ошибка редактирования игры:', err);
        return res.status(500).json({ error: 'Не удалось обновить игру' });
    }
});

// =========================
// ПРОГРЕСС ИЗУЧЕНИЯ СТАТЕЙ
// =========================

app.get('/api/my-progress', async (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Необходимо войти в аккаунт' });
    }
    try {
        const pool = await sql.connect(config);
        const result = await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .query(`
                SELECT
                    g.GameID,
                    g.GameName,
                    g.Description,
                    g.ImagePath,
                    COALESCE(p.Status, N'Не начато') AS Status
                FROM Games g
                LEFT JOIN GameProgress p
                    ON p.GameID = g.GameID AND p.UserID = @userId
                ORDER BY g.GameID;
            `);
        return res.json(result.recordset);
    } catch (err) {
        console.error('Ошибка получения прогресса статей:', err);
        return res.status(500).json({ error: 'Не удалось получить прогресс статей' });
    }
});

async function saveArticleProgress(req, res, status) {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'Необходимо войти в аккаунт' });
    }
    const gameName = typeof req.body.gameName === 'string' ? req.body.gameName.trim() : '';
    const allowedNames = ['Асық ату', 'Бес асық', 'Тоғыз құмалақ'];
    if (!allowedNames.includes(gameName)) {
        return res.status(400).json({ error: 'Неизвестная статья' });
    }
    try {
        const pool = await sql.connect(config);
        const result = await pool.request()
            .input('userId', sql.Int, req.session.userId)
            .input('gameName', sql.NVarChar(100), gameName)
            .input('status', sql.NVarChar(30), status)
            .query(`
                DECLARE @gameId INT;
                SELECT @gameId = GameID FROM Games WHERE GameName = @gameName;
                IF @gameId IS NULL
                    THROW 50001, N'Игра не найдена в таблице Games', 1;

                IF EXISTS (
                    SELECT 1 FROM GameProgress
                    WHERE UserID = @userId AND GameID = @gameId
                )
                BEGIN
                    UPDATE GameProgress
                    SET Status = CASE
                        WHEN Status = N'Прочитано' THEN Status
                        WHEN @status = N'Прочитано' THEN N'Прочитано'
                        ELSE N'Изучается'
                    END,
                    LastUpdated = GETDATE()
                    WHERE UserID = @userId AND GameID = @gameId;
                END
                ELSE
                BEGIN
                    INSERT INTO GameProgress (UserID, GameID, Status, LastUpdated)
                    VALUES (@userId, @gameId, @status, GETDATE());
                END;
            `);
        return res.json({ message: status === 'Прочитано' ? 'Статья прочитана' : 'Изучение начато' });
    } catch (err) {
        console.error('Ошибка сохранения прогресса:', err);
        return res.status(500).json({ error: 'Не удалось сохранить прогресс статьи' });
    }
}

app.post('/api/progress/start', (req, res) => saveArticleProgress(req, res, 'Изучается'));
app.post('/api/progress/complete', (req, res) => saveArticleProgress(req, res, 'Прочитано'));

// Обработка ошибок загрузки фотографии.
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        const message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Фотография должна быть не больше 5 МБ'
            : 'Не удалось загрузить фотографию';
        return res.status(400).json({ error: message });
    }
    if (err && err.message && err.message.includes('Разрешены только изображения')) {
        return res.status(400).json({ error: err.message });
    }
    return next(err);
});

// =========================
// ЗАПУСК СЕРВЕРА
// =========================

app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
});
