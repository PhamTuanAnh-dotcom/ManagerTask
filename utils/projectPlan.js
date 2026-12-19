import db from "../config/db.js";
import { editableProject, teamUsers, fail } from "./access.js";
import { refreshWork } from "./workProgress.js";

const list = (value) =>
  Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? "title" in value
        ? [value]
        : Object.values(value)
      : [];
function date(value, label, required = false) {
  if (!value && !required) return null;
  const s = String(value || "");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    Number.isNaN(Date.parse(s)) ||
    new Date(s + "T00:00:00Z").toISOString().slice(0, 10) !== s
  )
    fail(label + " không hợp lệ.");
  return s;
}
function title(value, label) {
  const s = String(value || "").trim();
  if (!s || s.length > 255) fail(label + " phải có từ 1 đến 255 ký tự.");
  return s;
}
export const priorities = ["low", "medium", "high", "urgent"];
export const statuses = ["todo", "in_progress", "review", "completed"];
export async function savePlan(req, projectId, body) {
  const name = title(body.title, "Tên dự án");
  const start = date(body.start_date, "Ngày bắt đầu", true);
  const end = date(body.end_date, "Deadline dự án", true);
  if (end < start) fail("Deadline dự án phải từ ngày bắt đầu trở đi.");
  const stages = list(body.stages);
  if (stages.length > 100) fail("Tối đa 100 giai đoạn.");
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    let teamId = body.team_id || null;
    if (projectId) {
      const project = await editableProject(
        projectId,
        req.session.user.id,
        conn,
        true,
      );
      teamId = project.team_id;
    } else if (teamId) {
      const [rows] = await conn.query(
        "SELECT id FROM teams WHERE id = ? AND leader_id = ? FOR UPDATE",
        [teamId, req.session.user.id],
      );
      if (!rows.length) fail("Chỉ trưởng nhóm được tạo dự án cho nhóm.");
    }
    const members = teamId ? await teamUsers(teamId, conn) : [req.session.user];
    const allowed = new Set(members.map((m) => String(m.id)));
    const days = Math.max(
      1,
      Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1,
    );
    if (!projectId) {
      const [r] = await conn.query(
        "INSERT INTO projects (user_id, team_id, title, description, start_date, end_date, total_days) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          req.session.user.id,
          teamId,
          name,
          String(body.description || ""),
          start,
          end,
          days,
        ],
      );
      projectId = r.insertId;
    } else {
      await conn.query(
        "UPDATE projects SET title = ?, description = ?, start_date = ?, end_date = ?, total_days = ? WHERE id = ?",
        [name, String(body.description || ""), start, end, days, projectId],
      );
    }
    const [oldStages] = await conn.query(
      "SELECT id FROM stages WHERE project_id = ? FOR UPDATE",
      [projectId],
    );
    const remaining = new Set(oldStages.map((s) => String(s.id)));
    let taskCount = 0;
    for (const [i, stage] of stages.entries()) {
      const hours =
        stage.allocated_hours === "" || stage.allocated_hours == null
          ? null
          : Number(stage.allocated_hours);
      if (
        hours !== null &&
        (!Number.isInteger(hours) || hours < 1 || hours > 100000)
      )
        fail("Số giờ giai đoạn không hợp lệ.");
      const values = [
        i + 1,
        title(stage.title, "Tên giai đoạn"),
        String(stage.description || ""),
        date(stage.deadline, "Deadline giai đoạn"),
        hours,
      ];
      let stageId = stage.id;
      if (stageId) {
        if (!remaining.delete(String(stageId))) fail("Giai đoạn không hợp lệ.");
        await conn.query(
          "UPDATE stages SET stage_number = ?, title = ?, description = ?, deadline = ?, allocated_hours = ? WHERE id = ? AND project_id = ?",
          [...values, stageId, projectId],
        );
      } else {
        const [r] = await conn.query(
          "INSERT INTO stages (stage_number, title, description, deadline, allocated_hours, project_id) VALUES (?, ?, ?, ?, ?, ?)",
          [...values, projectId],
        );
        stageId = r.insertId;
      }
      const tasks = list(stage.tasks);
      taskCount += tasks.length;
      if (taskCount > 1000) fail("Tối đa 1000 công việc mỗi dự án.");
      const [oldTasks] = await conn.query(
        "SELECT id FROM project_tasks WHERE stage_id = ? FOR UPDATE",
        [stageId],
      );
      const pending = new Set(oldTasks.map((t) => String(t.id)));
      for (const [j, task] of tasks.entries()) {
        const assignee = task.assignee_id || null;
        if (assignee && !allowed.has(String(assignee)))
          fail("Người được giao phải thuộc nhóm dự án.");
        const priority = task.priority || "medium";
        if (!priorities.includes(priority)) fail("Độ ưu tiên không hợp lệ.");
        const fields = [
          title(task.title, "Tên công việc"),
          String(task.description || ""),
          date(task.deadline, "Deadline công việc", true),
          priority,
          assignee,
          j + 1,
        ];
        if (task.id) {
          if (!pending.delete(String(task.id))) fail("Công việc không hợp lệ.");
          await conn.query(
            "UPDATE project_tasks SET title = ?, description = ?, deadline = ?, priority = ?, assignee_id = ?, position_number = ? WHERE id = ? AND stage_id = ?",
            [...fields, task.id, stageId],
          );
        } else {
          await conn.query(
            "INSERT INTO project_tasks (title, description, deadline, priority, assignee_id, position_number, stage_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [...fields, stageId],
          );
        }
      }
      for (const id of pending)
        await conn.query(
          "DELETE FROM project_tasks WHERE id = ? AND stage_id = ?",
          [id, stageId],
        );
    }
    for (const id of remaining)
      await conn.query("DELETE FROM stages WHERE id = ? AND project_id = ?", [
        id,
        projectId,
      ]);
    await refreshWork(conn, projectId);
    await conn.commit();
    return projectId;
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}
