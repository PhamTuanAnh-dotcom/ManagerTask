CREATE DATABASE ManagerTask CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ManagerTask;
CREATE TABLE IF NOT EXISTS tasks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
INSERT INTO tasks (title, completed, created_at) VALUES 
('Thiết kế cơ sở dữ liệu MySQL cho dự án TodoX', TRUE, NOW() - INTERVAL 1 DAY),
('Xây dựng RESTful API với Node.js và Express', TRUE, NOW() - INTERVAL 3 HOUR),
('Tích hợp bộ lọc theo thời gian và phân trang', FALSE, NOW() - INTERVAL 1 HOUR),
('Kiểm thử kết nối giữa Frontend React và Backend', FALSE, NOW());
drop DATABASE ManagerTask;