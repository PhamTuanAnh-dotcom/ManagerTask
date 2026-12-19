import db from "../config/db.js";

export async function migrateWork() {
  const [columns] = await db.query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'email'",
  );
  if (!columns.length)
    await db.query(
      "ALTER TABLE users ADD COLUMN email VARCHAR(254) NULL UNIQUE",
    );
  await db.query(
    "CREATE TABLE IF NOT EXISTS project_tasks (id INT AUTO_INCREMENT PRIMARY KEY, stage_id INT NOT NULL, title VARCHAR(255) NOT NULL, description TEXT, deadline DATE NULL, priority ENUM('low','medium','high','urgent') NOT NULL DEFAULT 'medium', status ENUM('todo','in_progress','review','completed') NOT NULL DEFAULT 'todo', progress INT NOT NULL DEFAULT 0, assignee_id INT NULL, submission_link VARCHAR(255), position_number INT NOT NULL DEFAULT 1, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (stage_id) REFERENCES stages(id) ON DELETE CASCADE, FOREIGN KEY (assignee_id) REFERENCES users(id) ON DELETE SET NULL)",
  );
  await db.query(
    "CREATE TABLE IF NOT EXISTS app_migrations (name VARCHAR(100) PRIMARY KEY)",
  );
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [done] = await conn.query(
      "SELECT name FROM app_migrations WHERE name = 'stage_tasks_v1' FOR UPDATE",
    );
    if (!done.length) {
      await conn.query(
        "INSERT INTO project_tasks (stage_id, title, description, deadline, assignee_id, status, progress) SELECT id, title, description, deadline, assignee_id, CASE status WHEN 'completed' THEN 'completed' WHEN 'in_progress' THEN 'in_progress' ELSE 'todo' END, CASE status WHEN 'completed' THEN 100 WHEN 'in_progress' THEN 50 ELSE 0 END FROM stages",
      );
      await conn.query(
        "INSERT INTO app_migrations (name) VALUES ('stage_tasks_v1')",
      );
    }
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
