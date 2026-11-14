import express from 'express';
import { getLoginPage, register, login, logout } from '../controllers/authController.js';

const router = express.Router();

router.get('/login', getLoginPage);
router.post('/register', register);
router.post('/login', login);
router.get('/logout', logout);

export default router;