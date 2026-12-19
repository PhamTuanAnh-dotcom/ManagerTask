import db from "../config/db.js";
import { GoogleGenAI } from "@google/genai";
import PDFDocument from "pdfkit";
import fs from "node:fs";
import { action, fail, flash, editableProject, visibleProject, teamUsers } from "../utils/access.js";
import { savePlan } from "../utils/projectPlan.js";
import { summarize } from "../utils/workProgress.js";

export const getHomePage = action(async (req, res) => {
  const userId = req.session.user.id;
  const [teams] = await db.query("SELECT t.*, u.username AS leader_name FROM teams t JOIN users u ON u.id = t.leader_id WHERE t.leader_id = ? OR EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = t.id AND m.user_id = ?) ORDER BY t.id DESC", [userId, userId]);
  for (const team of teams) team.members = await teamUsers(team.id);
  const [projects] = await db.query("SELECT p.*, t.name AS team_name, t.leader_id FROM projects p LEFT JOIN teams t ON t.id = p.team_id WHERE (p.team_id IS NULL AND p.user_id = ?) OR t.leader_id = ? OR EXISTS (SELECT 1 FROM team_members m WHERE m.team_id = p.team_id AND m.user_id = ?) ORDER BY p.created_at DESC", [userId, userId, userId]);
  for (const project of projects) {
    const [stages] = await db.query("SELECT * FROM stages WHERE project_id = ? ORDER BY stage_number, id", [project.id]);
    const [tasks] = await db.query("SELECT q.*, u.username AS assignee_name FROM project_tasks q JOIN stages s ON s.id = q.stage_id LEFT JOIN users u ON u.id = q.assignee_id WHERE s.project_id = ? ORDER BY q.position_number, q.id", [project.id]);
    for (const stage of stages) stage.tasks = tasks.filter(t => t.stage_id === stage.id);
    project.stages = stages;
    project.canEdit = project.team_id ? project.leader_id === userId : project.user_id === userId;
    summarize(project);
  }
  const notice = req.session.notice;
  delete req.session.notice;
  res.render("home", { user: req.session.user, projects, teams, notice });
});
export const createProject = action(async (req, res) => {
  await savePlan(req, null, req.body);
  flash(req, "Đã tạo dự án."); res.redirect("/projects");
});
export const editProject = action(async (req, res) => {
  await savePlan(req, req.params.projectId, req.body);
  flash(req, "Đã lưu dự án."); res.redirect("/projects");
});
export const getEditPage = action(async (req, res) => {
  const project = await editableProject(req.params.projectId, req.session.user.id);
  const [stages] = await db.query("SELECT * FROM stages WHERE project_id = ? ORDER BY stage_number, id", [project.id]);
  for (const stage of stages) {
    const [tasks] = await db.query("SELECT * FROM project_tasks WHERE stage_id = ? ORDER BY position_number, id", [stage.id]);
    stage.tasks = tasks;
  }
  const members = project.team_id ? await teamUsers(project.team_id) : [req.session.user];
  res.render("project-form", { project, stages, members, teams: [], user: req.session.user });
});
export const getNewPage = action(async (req, res) => {
  const [teams] = await db.query("SELECT * FROM teams WHERE leader_id = ? ORDER BY name", [req.session.user.id]);
  for (const team of teams) team.members = await teamUsers(team.id);
  res.render("project-form", { project: null, stages: [], members: [req.session.user], teams, user: req.session.user });
});
export const createProjectByAI = action(async (req, res) => {
  const promptText = String(req.body.promptText || "").trim();
  if (!promptText) fail("Vui lòng nhập đề bài.");
  if (req.body.team_id) {
    const [rows] = await db.query("SELECT id FROM teams WHERE id = ? AND leader_id = ?", [req.body.team_id, req.session.user.id]);
    if (!rows.length) fail("Chỉ trưởng nhóm được tạo dự án cho nhóm.");
  }
  const ai = new GoogleGenAI({});
  const prompt = "Lập kế hoạch dự án tiếng Việt cho đề bài: " + promptText +
    ". Trả JSON với project_title, start_date, end_date (YYYY-MM-DD), total_days, stages là mảng gồm title, description, allocated_hours (số nguyên dương), deadline (YYYY-MM-DD), tasks là mảng gồm title, description, deadline (YYYY-MM-DD), priority (low, medium, high, urgent). Ngày hiện tại là " + new Date().toISOString().slice(0,10) + ".";
  let response;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      response = await ai.models.generateContent({ model: "gemini-3.5-flash-lite", contents: prompt, config: { responseMimeType: "application/json" } });
      break;
    } catch (error) {
      if (attempt === 2 || ![429, 503].includes(Number(error.status))) throw error;
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  const result = JSON.parse(response.text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
  const today = new Date().toISOString().slice(0,10);
  const start = result.start_date || today;
  const hours = (result.stages || []).reduce((sum, s) => sum + (Number(s.allocated_hours) || 0), 0);
  const end = result.end_date || new Date(Date.parse(start) + (Math.max(1, Number(result.total_days) || Math.ceil(hours / 8) || 1)-1)*86400000).toISOString().slice(0,10);
  const stages = (result.stages || []).map(s => ({ ...s, tasks: (s.tasks?.length ? s.tasks : [{ title: s.title, description: s.description, priority: "medium" }]).map(t => ({ ...t, deadline: t.deadline || s.deadline || end })) }));
  await savePlan(req, null, { title: result.project_title || "Dự án AI", description: promptText, start_date: start, end_date: end, stages, team_id: req.body.team_id });
  flash(req, "Đã tạo dự án AI. Bạn có thể chỉnh sửa toàn bộ kế hoạch."); res.redirect("/projects");
});
export const downloadProjectPDF = async (req, res) => {
  try {
    const project = await visibleProject(req.params.projectId, req.session.user.id);
    if (!project) return res.status(404).send("Không tìm thấy dự án.");
    if (project.status !== "completed") return res.status(409).send("Dự án chưa hoàn thành.");
    const [tasks] = await db.query("SELECT q.*, s.title AS stage_title, u.username AS assignee_name FROM project_tasks q JOIN stages s ON s.id = q.stage_id LEFT JOIN users u ON u.id = q.assignee_id WHERE s.project_id = ? ORDER BY s.stage_number, q.position_number", [project.id]);
    const doc = new PDFDocument({ margin: 45 });
    res.attachment("bao_cao_du_an_" + project.id + ".pdf"); doc.pipe(res);
    const font = ["C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find(p => fs.existsSync(p));
    if (font) doc.font(font);
    const display = s => font ? String(s || "") : String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D");
    doc.fontSize(19).text(display("Báo cáo dự án"));
    doc.moveDown().fontSize(13).text(display(project.title));
    for (const t of tasks) {
      doc.moveDown().fontSize(12).text(display(t.stage_title + " · " + t.title));
      doc.fontSize(10).text(display("Phụ trách: " + (t.assignee_name || "Chưa phân công")));
      doc.text(display(t.description)); doc.text(display(t.submission_link));
    }
    doc.end();
  } catch (error) {
    console.error("Lỗi tải báo cáo:", error.message);
    if (!res.headersSent) res.status(500).send("Lỗi tạo báo cáo."); else res.end();
  }
};
