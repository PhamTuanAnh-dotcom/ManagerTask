import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import db from './config/db.js';

dotenv.config();
const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Cấu hình thư mục views sử dụng EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Trang chủ: Lấy dữ liệu MySQL và render ra views/index.ejs
app.get('/', async (req, res) => {
    const { status = 'all' } = req.query;
    let query = 'SELECT * FROM tasks';
    if (status === 'active') query += ' WHERE completed = FALSE';
    if (status === 'completed') query += ' WHERE completed = TRUE';
    query += ' ORDER BY created_at DESC';

    const [tasks] = await db.query(query);
    res.render('index', { tasks, status });
});

// Thêm công việc
app.post('/tasks', async (req, res) => {
    const { title } = req.body;
    if (title?.trim()) {
        await db.query('INSERT INTO tasks (title) VALUES (?)', [title.trim()]);
    }
    res.redirect('/');
});

// Đổi trạng thái hoàn thành
app.post('/tasks/:id/toggle', async (req, res) => {
    await db.query('UPDATE tasks SET completed = NOT completed WHERE id = ?', [req.params.id]);
    res.redirect('/');
});

// Xóa công việc
app.post('/tasks/:id/delete', async (req, res) => {
    await db.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
    res.redirect('/');
});

app.listen(5000, () => console.log('🚀 Chạy tại http://localhost:5000'));