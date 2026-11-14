import express from 'express';
import { getHomePage, createProjectByAI, updateStageStatus, downloadProjectPDF } from '../controllers/projectController.js';

const router = express.Router();

const isAuthenticated = (req, res, next) => {
    if (!req.session.user) {
        return res.redirect('/auth/login');
    }
    next();
};

router.get('/projects', isAuthenticated, getHomePage);
router.post('/projects/ai-create', isAuthenticated, createProjectByAI);
router.post('/stages/:stageId/complete', isAuthenticated, updateStageStatus);

router.get('/', (req, res) => {
    res.redirect('/auth/login');
});
router.get('/projects/download-report/:projectId', downloadProjectPDF);

export default router;