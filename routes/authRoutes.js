import express from 'express';
import { getLoginPage, register, login, logout, setEmail } from '../controllers/authController.js';
import { isAuthenticated } from "../utils/access.js";

const router = express.Router();

router.get('/login', getLoginPage);
router.post('/register', register);
router.post('/login', login);
router.get('/logout', logout);
router.post("/email", isAuthenticated, setEmail);

export default router;
