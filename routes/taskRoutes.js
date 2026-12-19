import express from "express";
import {
  getHomePage,
  getNewPage,
  createProjectByAI,
  createProject,
  getEditPage,
  editProject,
  downloadProjectPDF,
} from "../controllers/projectController.js";
import {
  createTeam,
  addMember,
  removeMember,
  transferLeadership,
} from "../controllers/teamController.js";
import { updateTask } from "../controllers/workController.js";
import { isAuthenticated } from "../utils/access.js";

const router = express.Router();
router.get("/", (req, res) => res.redirect("/auth/login"));
router.use(isAuthenticated);
router.get("/projects", getHomePage);
router.get("/projects/new", getNewPage);
router.post("/projects", createProject);
router.get("/projects/:projectId/edit", getEditPage);
router.post("/projects/:projectId/edit", editProject);
router.post("/projects/ai-create", createProjectByAI);
router.post("/tasks/:taskId/update", updateTask);
router.get("/projects/download-report/:projectId", downloadProjectPDF);
router.post("/teams", createTeam);
router.post("/teams/:teamId/members", addMember);
router.post("/teams/:teamId/members/:userId/remove", removeMember);
router.post("/teams/:teamId/transfer/:userId", transferLeadership);
export default router;
