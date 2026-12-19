import test from "node:test";
import assert from "node:assert/strict";
import ejs from "ejs";
import vm from "node:vm";
import db from "../config/db.js";
import { editableProject, leaderTeam, visibleProject } from "../utils/access.js";
import { updateTask } from "../controllers/workController.js";
import { summarize } from "../utils/workProgress.js";

test("management and visibility require access", async () => {
  const connection = { query: async () => [[]] };
  await assert.rejects(editableProject(1, 2, connection), /quyền/);
  await assert.rejects(leaderTeam(1, 2, connection), /quyền/);
  const original = db.query; db.query = connection.query;
  try { assert.equal(await visibleProject(1, 2), undefined); } finally { db.query = original; }
});
test("members cannot update another person's task", async () => {
  const original = db.getConnection;
  db.getConnection = async () => ({ beginTransaction: async () => {}, rollback: async () => {}, release: () => {},
    query: async () => [[{ id: 4, team_id: 7, leader_id: 1, assignee_id: 2 }]] });
  const req = { session: { user: { id: 9 } }, params: { taskId: 4 }, body: { status: "completed", progress: 100 } };
  try { await updateTask(req, { redirect() {} }); assert.match(req.session.notice, /quyền/); }
  finally { db.getConnection = original; }
});
test("progress aggregates tasks and members", () => {
  const project = { stages: [{ tasks: [{ progress: 100, status: "completed", assignee_id: 1, assignee_name: "A" },
    { progress: 50, status: "in_progress", assignee_id: 2, assignee_name: "B" }] }] };
  summarize(project);
  assert.equal(project.progress, 75); assert.equal(project.completedCount, 1);
  assert.equal(project.people[1].progress, 50);
});
test("dashboard and nested editor render with valid scripts", async () => {
  const user = { id: 1, username: "leader" };
  const team = { id: 2, name: "Team", leader_id: 1, leader_name: "leader", members: [user] };
  const stage = { id: 4, stage_number: 1, title: "Stage", tasks: [{ id: 5, title: "Task", status: "todo", progress: 0, priority: "medium" }] };
  const project = { id: 3, title: "Project", team_id: 2, team_name: "Team", canEdit: true, status: "planning", stages: [stage] };
  summarize(project);
  for (const [view, data] of [
    ["home", { user, teams: [team], projects: [project], notice: null }],
    ["project-form", { user, project: null, stages: [], members: [user], teams: [team] }],
    ["project-form", { user, project, stages: [stage], members: [user], teams: [] }]
  ]) {
    const html = await ejs.renderFile("views/" + view + ".ejs", data);
    assert.ok(html.includes("ManagerTask"));
    for (const match of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(match[1]);
  }
});
