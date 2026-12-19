import db from "../config/db.js";
import { action, fail, leaderTeam, flash } from "../utils/access.js";

export const createTeam = action(async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name || name.length > 255) fail("Tên nhóm phải có từ 1 đến 255 ký tự.");
  await db.query("INSERT INTO teams (name, leader_id) VALUES (?, ?)", [
    name,
    req.session.user.id,
  ]);
  flash(req, "Đã tạo nhóm. Bạn là trưởng nhóm.");
  res.redirect("/projects");
});
export const addMember = action(async (req, res) => {
  const teamId = req.params.teamId;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await leaderTeam(teamId, req.session.user.id, connection, true);
    const [users] = await connection.query(
      "SELECT id FROM users WHERE username = ? OR email = ? ORDER BY username = ? DESC LIMIT 1",
      Array(3).fill(String(req.body.username || "").trim()),
    );
    if (!users.length) fail("Không tìm thấy tài khoản.");
    if (users[0].id === req.session.user.id) fail("Trưởng nhóm đã thuộc nhóm.");
    await connection.query(
      "INSERT IGNORE INTO team_members (team_id, user_id) VALUES (?, ?)",
      [teamId, users[0].id],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  flash(req, "Đã thêm thành viên hoặc tài khoản đã có trong nhóm.");
  res.redirect("/projects");
});
export const removeMember = action(async (req, res) => {
  const { teamId, userId } = req.params;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await leaderTeam(teamId, req.session.user.id, connection, true);
    await connection.query(
      "UPDATE project_tasks q JOIN stages s ON s.id = q.stage_id JOIN projects p ON p.id = s.project_id SET q.assignee_id = NULL WHERE p.team_id = ? AND q.assignee_id = ?",
      [teamId, userId],
    );
    await connection.query(
      "DELETE FROM team_members WHERE team_id = ? AND user_id = ?",
      [teamId, userId],
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  flash(req, "Đã xóa thành viên và bỏ các phân công của họ trong nhóm.");
  res.redirect("/projects");
});

export const transferLeadership = action(async (req, res) => {
  const { teamId, userId } = req.params;
  const previous = req.session.user.id;
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await leaderTeam(teamId, previous, conn, true);
    const [members] = await conn.query("SELECT user_id FROM team_members WHERE team_id = ? AND user_id = ? FOR UPDATE", [teamId, userId]);
    if (!members.length) fail("Người nhận quyền phải là thành viên nhóm.");
    await conn.query("UPDATE teams SET leader_id = ? WHERE id = ?", [userId, teamId]);
    await conn.query("DELETE FROM team_members WHERE team_id = ? AND user_id = ?", [teamId, userId]);
    await conn.query("INSERT IGNORE INTO team_members (team_id, user_id) VALUES (?, ?)", [teamId, previous]);
    await conn.commit();
  } catch (error) { await conn.rollback(); throw error; }
  finally { conn.release(); }
  flash(req, "Đã chuyển quyền trưởng nhóm. Bạn trở thành thành viên.");
  res.redirect("/projects");
});
