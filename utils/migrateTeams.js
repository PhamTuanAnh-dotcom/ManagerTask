import db from "../config/db.js";

// Additive migration for databases created with dataMT.sql.
export async function migrateTeams() {
  await db.query(`CREATE TABLE IF NOT EXISTS teams (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        leader_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (leader_id) REFERENCES users(id) ON DELETE CASCADE
    )`);
  await db.query(`CREATE TABLE IF NOT EXISTS team_members (
        team_id INT NOT NULL,
        user_id INT NOT NULL,
        PRIMARY KEY (team_id, user_id),
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`);
  for (const [table, column, reference] of [
    ["projects", "team_id", "teams"],
    ["stages", "assignee_id", "users"],
  ]) {
    const [columns] = await db.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column],
    );
    if (!columns.length) {
      await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} INT NULL,
                ADD CONSTRAINT fk_${table}_${column} FOREIGN KEY (${column}) REFERENCES ${reference}(id) ON DELETE SET NULL`);
    }
  }
}
