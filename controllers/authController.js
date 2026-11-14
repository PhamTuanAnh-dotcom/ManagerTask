import db from '../config/db.js';
import bcrypt from 'bcryptjs';

export const getLoginPage = (req, res) => {
    if (req.session.user) {
        return res.redirect('/projects'); // Đã đăng nhập thì chuyển hướng vào trong hệ thống
    }
    res.render('index', { error: null });
};

export const register = async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.render('index', { error: 'Vui lòng nhập đầy đủ thông tin!' });
        }

        const [existing] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
        if (existing.length > 0) {
            return res.render('index', { error: 'Tên đăng nhập đã tồn tại!' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query('INSERT INTO users (username, password) VALUES (?, ?)', [username, hashedPassword]);
        res.render('index', { error: 'Đăng ký thành công! Hãy đăng nhập.' });
    } catch (error) {
        console.error('Lỗi đăng ký:', error);
        res.render('index', { error: 'Lỗi hệ thống khi đăng ký.' });
    }
};

export const login = async (req, res) => {
    try {
        const { username, password } = req.body;
        
        const [users] = await db.query('SELECT * FROM users WHERE username = ?', [username]);
        if (users.length === 0) {
            return res.render('index', { error: 'Tài khoản không tồn tại!' });
        }

        const user = users[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.render('index', { error: 'Mật khẩu không chính xác!' });
        }

        req.session.user = { id: user.id, username: user.username };
        res.redirect('/projects');
    } catch (error) {
        console.error('Lỗi đăng nhập:', error);
        res.render('index', { error: 'Lỗi hệ thống khi đăng nhập.' });
    }
};

export const logout = (req, res) => {
    req.session.destroy(() => {
        res.redirect('/auth/login');
    });
};