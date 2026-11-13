import db from '../config/db.js';

// 1. Lấy danh sách công việc (Lọc trạng thái, thời gian, tìm kiếm, phân trang + Thống kê)
export const getTasks = async (req, res) => {
    try {
        const {
            status = 'all',
            timeframe = 'all',
            search = '',
            page = 1,
            limit = 5
        } = req.query;

        const currentPage = Math.max(1, parseInt(page));
        const pageSize = Math.max(1, parseInt(limit));
        const offset = (currentPage - 1) * pageSize;

        let conditions = [];
        let params = [];

        // Lọc theo trạng thái
        if (status === 'active') {
            conditions.push('completed = FALSE');
        } else if (status === 'completed') {
            conditions.push('completed = TRUE');
        }

        // Lọc theo mốc thời gian (MySQL Date Functions)
        if (timeframe === 'today') {
            conditions.push('DATE(created_at) = CURDATE()');
        } else if (timeframe === 'week') {
            conditions.push('YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1)');
        } else if (timeframe === 'month') {
            conditions.push('YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE())');
        }

        // Tìm kiếm theo tiêu đề
        if (search.trim() !== '') {
            conditions.push('title LIKE ?');
            params.push(`%${search.trim()}%`);
        }

        const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

        // Đếm tổng số bản ghi khớp điều kiện lọc (để tính tổng số trang)
        const [countRows] = await db.query(
            `SELECT COUNT(*) AS totalFiltered FROM tasks ${whereClause}`,
            params
        );
        const totalFiltered = countRows[0].totalFiltered;
        const totalPages = Math.ceil(totalFiltered / pageSize) || 1;

        // Lấy danh sách phân trang
        const [tasks] = await db.query(
            `SELECT id, title, Boolean(completed) as completed, created_at, updated_at 
             FROM tasks ${whereClause} 
             ORDER BY created_at DESC 
             LIMIT ? OFFSET ?`,
            [...params, pageSize, offset]
        );

        // Lấy số liệu thống kê tổng quan cho 3 thẻ Dashboard
        const [statsRows] = await db.query(`
            SELECT 
                COUNT(*) AS total,
                SUM(CASE WHEN completed = FALSE THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN completed = TRUE THEN 1 ELSE 0 END) AS completed
            FROM tasks
        `);

        const stats = {
            total: Number(statsRows[0].total || 0),
            active: Number(statsRows[0].active || 0),
            completed: Number(statsRows[0].completed || 0)
        };

        res.status(200).json({
            tasks: tasks.map(t => ({ ...t, completed: Boolean(t.completed) })),
            pagination: {
                currentPage,
                totalPages,
                totalItems: totalFiltered,
                limit: pageSize
            },
            stats
        });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi server khi lấy danh sách công việc', error: error.message });
    }
};

// 2. Thêm công việc mới
export const createTask = async (req, res) => {
    try {
        const { title } = req.body;
        if (!title || title.trim() === '') {
            return res.status(400).json({ message: 'Tiêu đề công việc không được để trống' });
        }

        const [result] = await db.query(
            'INSERT INTO tasks (title) VALUES (?)',
            [title.trim()]
        );

        const [newTask] = await db.query(
            'SELECT id, title, completed, created_at, updated_at FROM tasks WHERE id = ?',
            [result.insertId]
        );

        res.status(201).json({
            ...newTask[0],
            completed: Boolean(newTask[0].completed)
        });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi khi tạo công việc', error: error.message });
    }
};

// 3. Cập nhật công việc (Sửa tiêu đề hoặc đổi trạng thái hoàn thành)
export const updateTask = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, completed } = req.body;

        const [existing] = await db.query('SELECT * FROM tasks WHERE id = ?', [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: 'Không tìm thấy công việc' });
        }

        const updatedTitle = title !== undefined ? title.trim() : existing[0].title;
        const updatedCompleted = completed !== undefined ? completed : existing[0].completed;

        await db.query(
            'UPDATE tasks SET title = ?, completed = ? WHERE id = ?',
            [updatedTitle, updatedCompleted, id]
        );

        const [updatedTask] = await db.query('SELECT * FROM tasks WHERE id = ?', [id]);

        res.status(200).json({
            ...updatedTask[0],
            completed: Boolean(updatedTask[0].completed)
        });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi khi cập nhật công việc', error: error.message });
    }
};

// 4. Xóa công việc
export const deleteTask = async (req, res) => {
    try {
        const { id } = req.params;
        const [result] = await db.query('DELETE FROM tasks WHERE id = ?', [id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: 'Không tìm thấy công việc để xóa' });
        }

        res.status(200).json({ message: 'Đã xóa công việc thành công', id: Number(id) });
    } catch (error) {
        res.status(500).json({ message: 'Lỗi khi xóa công việc', error: error.message });
    }
};