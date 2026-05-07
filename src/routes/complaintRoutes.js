import express from 'express';
import * as complaintController from '../controllers/complaintController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import multer from 'multer';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

router.use(authMiddleware);

// Create complaint — residents and admins only
router.post(
  '/',
  roleMiddleware('RESIDENT', 'ADMIN'),
  upload.single('image'),
  complaintController.createComplaintController
);

// All complaints — admin only
router.get('/', roleMiddleware('ADMIN'), complaintController.getComplaintsController);

// Resident's own complaints
router.get('/user/own', complaintController.getComplaintsByUserController);

// Technician's assigned complaints
router.get('/assigned', roleMiddleware('TECHNICIAN'), complaintController.getAssignedComplaintsController);

// Technician stats — must be before /:id to avoid route collision
router.get('/technician/:technicianId/stats', complaintController.updateTechnicianStatsController);

// Admin SLA manual check
router.post('/sla/check', roleMiddleware('ADMIN'), complaintController.checkSLAController);

// Single complaint — must come after all fixed paths
router.get('/:id', complaintController.getComplaintByIdController);

// Status update with role-based transition enforcement
router.patch('/:id/status', complaintController.updateStatusController);

export default router;
