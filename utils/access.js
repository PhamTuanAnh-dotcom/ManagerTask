import db from "../config/db.js";

export const isAuthenticated = (req, res, next) =>
  req.session.user ? next() : res.redirect("/auth/login");
export function flash(req, message) {
  req.session.notice = message;
}
export function action(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error("Lỗi xử lý:", error.message);
      flash(
        req,
        error.publicMessage || "Không thể xử lý yêu cầu. Vui lòng thử lại.",
      );
      res.redirect("/projects");
    }
  };
}
export function fail(message) {
  const error = new Error(message);
  error.publicMessage = message;
  throw error;
}
export async function leaderTeam(
  teamId,
  userId,
  connection = db,
  lock = false,
) {
  const [rows] = await connection.query(
    "SELECT * FROM teams WHERE id = ? AND leader_id = ?" +
      (lock ? " FOR UPDATE" : ""),
    [teamId, userId],
  );
  if (!rows.length) fail("Bạn không có quyền quản lý nhóm này.");
  return rows[0];
}
export async function editableProject(
  id,
  userId,
  connection = db,
  lock = false,
) {
  const [rows] = await connection.query(
    `SELECT p.* FROM projects p LEFT JOIN teams t ON t.id = p.team_id
        WHERE p.id = ? AND ((p.team_id IS NULL AND p.user_id = ?) OR t.leader_id = ?)` +
      (lock ? " FOR UPDATE" : ""),
    [id, userId, userId],
  );
  if (!rows.length) fail("Bạn không có quyền chỉnh sửa dự án này.");
  return rows[0];
}
export async function visibleProject(id, userId) {
  const [rows] = await db.query(
    `SELECT p.*, t.leader_id FROM projects p LEFT JOIN teams t ON t.id = p.team_id
        WHERE p.id = ? AND ((p.team_id IS NULL AND p.user_id = ?) OR t.leader_id = ?
        OR EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = p.team_id AND m.user_id = ?))`,
    [id, userId, userId, userId],
  );
  return rows[0];
}
export async function teamUsers(teamId, connection = db) {
  if (!teamId) return [];
  const [rows] = await connection.query(
    `SELECT u.id, u.username FROM users u
        JOIN teams t ON t.leader_id = u.id WHERE t.id = ?
        UNION SELECT u.id, u.username FROM users u JOIN team_members m ON m.user_id = u.id WHERE m.team_id = ?`,
    [teamId, teamId],
  );
  return rows;
}
