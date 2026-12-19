import db from "../config/db.js";
import { action, fail, flash } from "../utils/access.js";
import { statuses } from "../utils/projectPlan.js";
import { refreshWork } from "../utils/workProgress.js";

export const updateTask = action(async (req, res) => {
  const status = String(req.body.status || "");
  const progress = Number(req.body.progress);
  const link = String(req.body.submission_link || "").trim();
  if (!statuses.includes(status) || !Number.isInteger(progress) || progress < 0 || progress > 100 ||
      (status === "todo" && progress !== 0) || (status === "in_progress" && (progress < 1 || progress > 99)) ||
      (["review", "completed"].includes(status) && progress !== 100)) fail("Trạng thái và phần trăm tiến độ không phù hợp.");
  if (link.length > 255) fail("Link sản phẩm tối đa 255 ký tự.");
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query("SELECT q.*, s.project_id, p.user_id, p.team_id, t.leader_id FROM project_tasks q JOIN stages s ON s.id = q.stage_id JOIN projects p ON p.id = s.project_id LEFT JOIN teams t ON t.id = p.team_id WHERE q.id = ? FOR UPDATE", [req.params.taskId]);
    const task = rows[0], userId = req.session.user.id;
    const leader = task && (task.team_id ? task.leader_id === userId : task.user_id === userId);
    if (!task || (!leader && task.assignee_id !== userId)) fail("Bạn không có quyền cập nhật công việc này.");
    if (!leader && task.team_id) {
      const [members] = await conn.query("SELECT 1 FROM team_members WHERE team_id = ? AND user_id = ?", [task.team_id, userId]);
      if (!members.length) fail("Bạn không còn thuộc nhóm này.");
    }
    await conn.query("UPDATE project_tasks SET status = ?, progress = ?, submission_link = ? WHERE id = ?", [status, progress, link || null, task.id]);
    await refreshWork(conn, task.project_id);
    await conn.commit();
  } catch (error) { await conn.rollback(); throw error; }
  finally { conn.release(); }
  flash(req, "Đã cập nhật công việc."); res.redirect("/projects");
});
