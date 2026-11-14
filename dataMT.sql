CREATE DATABASE ManagerTask CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ManagerTask;
CREATE TABLE IF NOT EXISTS tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
-- Bảng người dùng (Xác thực đăng nhập/đăng ký)
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Bảng dự án (Nhận từ đề bài, thời gian, yêu cầu của người dùng)
CREATE TABLE IF NOT EXISTS projects (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    total_days INT, -- Thời gian tổng cộng (ngày)
    start_date DATE,
    end_date DATE,
    status ENUM('planning', 'in_progress', 'completed') DEFAULT 'planning',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Bảng các giai đoạn (Được AI phân chia nhỏ)
CREATE TABLE IF NOT EXISTS stages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    project_id INT,
    stage_number INT,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    allocated_hours INT, -- Số giờ phân bổ (tính trên 8h/ngày)
    deadline DATE,
    status ENUM('pending', 'in_progress', 'completed') DEFAULT 'pending',
    submission_link VARCHAR(255), -- Link nộp sản phẩm của giai đoạn
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);
INSERT INTO tasks (title, completed, created_at) VALUES 
('Thiết kế cơ sở dữ liệu MySQL cho dự án TodoX', TRUE, NOW() - INTERVAL 1 DAY),
('Xây dựng RESTful API với Node.js và Express', TRUE, NOW() - INTERVAL 3 HOUR),
('Tích hợp bộ lọc theo thời gian và phân trang', FALSE, NOW() - INTERVAL 1 HOUR),
('Kiểm thử kết nối giữa Frontend React và Backend', FALSE, NOW());
drop DATABASE ManagerTask;