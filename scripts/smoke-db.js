import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import db from "../config/db.js";
import { createTeam, addMember, removeMember, transferLeadership } from "../controllers/teamController.js";
import { createProject, editProject } from "../controllers/projectController.js";
import { updateTask } from "../controllers/workController.js";
import { visibleProject } from "../utils/access.js";

const conn = await db.getConnection();
const originalQuery = db.query, originalGet = db.getConnection;
const begin = conn.beginTransaction.bind(conn), rollback = conn.rollback.bind(conn);
try {
  await begin();
  db.query = conn.query.bind(conn);
  db.getConnection = async () => ({ query: conn.query.bind(conn), beginTransaction: async () => {},
    commit: async () => {}, rollback: async () => {}, release: () => {} });
  const suffix = randomUUID().slice(0,12), names = ["leader_"+suffix,"member_"+suffix,"other_"+suffix], ids = [];
  for (const name of names) {
    const [r] = await conn.query("INSERT INTO users (username, password) VALUES (?, ?)", [name, "test"]);
    ids.push(r.insertId);
  }
  async function invoke(handler, user, body = {}, params = {}) {
    const req = { session: { user: { id: user, username: names[ids.indexOf(user)] } }, body, params };
    await handler(req, { redirect() {} }); return req.session.notice;
  }
  assert.match(await invoke(createTeam, ids[0], { name: "Smoke "+suffix }), /Đã tạo nhóm/);
  const [[team]] = await conn.query("SELECT id FROM teams WHERE leader_id = ? AND name = ?", [ids[0], "Smoke "+suffix]);
  assert.match(await invoke(addMember, ids[0], { username: names[1] }, { teamId: team.id }), /Đã thêm/);
  const plan = { title: "Smoke project", team_id: team.id, start_date: "2026-01-01", end_date: "2026-01-31",
    stages: [{ title: "Stage", tasks: [{ title: "Work", deadline: "2026-01-20", priority: "high", assignee_id: ids[1] }] }] };
  assert.match(await invoke(createProject, ids[0], plan), /Đã tạo dự án/);
  const [[project]] = await conn.query("SELECT id FROM projects WHERE team_id = ?", [team.id]);
  const [[stage]] = await conn.query("SELECT id FROM stages WHERE project_id = ?", [project.id]);
  const [[task]] = await conn.query("SELECT id, assignee_id FROM project_tasks WHERE stage_id = ?", [stage.id]);
  assert.equal(task.assignee_id, ids[1]);
  assert.ok(await visibleProject(project.id, ids[1])); assert.equal(await visibleProject(project.id, ids[2]), undefined);
  assert.match(await invoke(editProject, ids[1], plan, { projectId: project.id }), /quyền/);
  assert.match(await invoke(updateTask, ids[2], { status: "completed", progress: 100 }, { taskId: task.id }), /quyền/);
  assert.match(await invoke(updateTask, ids[1], { status: "completed", progress: 100 }, { taskId: task.id }), /Đã cập nhật/);
  const [[done]] = await conn.query("SELECT status FROM projects WHERE id = ?", [project.id]);
  assert.equal(done.status, "completed");
  const edited = { ...plan, title: "Edited", stages: [{ id: stage.id, title: "Updated stage",
    tasks: [{ id: task.id, title: "Updated task", deadline: "2026-01-22", priority: "urgent", assignee_id: ids[1] },
      { title: "Next", deadline: "2026-01-25", priority: "low" }] }] };
  assert.match(await invoke(editProject, ids[0], edited, { projectId: project.id }), /Đã lưu/);
  assert.match(await invoke(transferLeadership, ids[0], {}, { teamId: team.id, userId: ids[1] }), /Đã chuyển/);
  assert.match(await invoke(removeMember, ids[1], {}, { teamId: team.id, userId: ids[0] }), /Đã xóa/);
  assert.equal(await visibleProject(project.id, ids[0]), undefined);
  console.log("MySQL smoke test passed. Rolling back test data.");
} finally {
  db.query = originalQuery; db.getConnection = originalGet;
  await rollback(); conn.release(); await db.end();
}
