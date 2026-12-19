export async function refreshWork(conn, projectId) {
  await conn.query(
    "UPDATE stages s LEFT JOIN (SELECT stage_id, COUNT(*) AS total, SUM(status = 'completed') AS done, SUM(status <> 'todo') AS started FROM project_tasks GROUP BY stage_id) x ON x.stage_id = s.id SET s.status = CASE WHEN x.total > 0 AND x.done = x.total THEN 'completed' WHEN x.started > 0 THEN 'in_progress' ELSE 'pending' END WHERE s.project_id = ?",
    [projectId],
  );
  const [rows] = await conn.query(
    "SELECT COUNT(*) AS total, SUM(status = 'completed') AS done, SUM(status <> 'pending') AS started FROM stages WHERE project_id = ?",
    [projectId],
  );
  const r = rows[0];
  const status =
    Number(r.total) > 0 && Number(r.done) === Number(r.total)
      ? "completed"
      : Number(r.started) > 0
        ? "in_progress"
        : "planning";
  await conn.query("UPDATE projects SET status = ? WHERE id = ?", [
    status,
    projectId,
  ]);
}
export function summarize(project) {
  const tasks = project.stages.flatMap((s) => s.tasks);
  const average = (list) =>
    list.length
      ? Math.round(
          list.reduce((sum, t) => sum + Number(t.progress), 0) / list.length,
        )
      : 0;
  project.progress = average(tasks);
  project.taskCount = tasks.length;
  project.completedCount = tasks.filter((t) => t.status === "completed").length;
  const people = new Map();
  for (const task of tasks) {
    const key = task.assignee_id || 0;
    if (!people.has(key))
      people.set(key, {
        name: task.assignee_name || "Chưa phân công",
        tasks: [],
      });
    people.get(key).tasks.push(task);
  }
  project.people = [...people.values()].map((p) => ({
    name: p.name,
    count: p.tasks.length,
    progress: average(p.tasks),
  }));
  for (const stage of project.stages) stage.progress = average(stage.tasks);
}
