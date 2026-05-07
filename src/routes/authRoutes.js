import express from 'express';
import * as authController from '../controllers/authController.js';
import { authMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.post('/login', authController.loginController);
router.post('/refresh', authController.refreshTokenController);
router.get('/me', authMiddleware, authController.getUserController);
router.put('/availability', authMiddleware, authController.updateAvailabilityController);
router.get('/technicians', authMiddleware, authController.getTechniciansController);

export default router;
