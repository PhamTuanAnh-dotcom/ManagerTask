import express from 'express';
import session from 'express-session';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';

dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Cấu hình View Engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Cấu hình Session quản lý đăng nhập
app.use(session({
    secret: 'managertask_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 } // Phiên kéo dài 1 ngày
}));

// Routes
app.use('/auth', authRoutes);
app.use('/', taskRoutes);

app.listen(PORT, () => {
    console.log(`🚀 Hệ thống đang chạy tại: http://localhost:${PORT}`);
});