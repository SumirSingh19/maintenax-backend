import * as complaintService from '../services/complaintService.js';
import fs from 'fs';
import path from 'path';

const uploadDir = path.resolve('uploads');

// Which status transitions each role may perform
const VALID_TRANSITIONS = {
  TECHNICIAN: {
    ASSIGNED: ['IN_PROGRESS'],
    IN_PROGRESS: ['RESOLVED'],
  },
  RESIDENT: {
    RESOLVED: ['CLOSED', 'CREATED'], // CREATED = reopen
  },
  ADMIN: {
    CREATED:     ['ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
    ASSIGNED:    ['IN_PROGRESS', 'CREATED', 'RESOLVED', 'CLOSED'],
    IN_PROGRESS: ['ASSIGNED', 'RESOLVED', 'CLOSED'],
    RESOLVED:    ['CLOSED', 'CREATED', 'IN_PROGRESS'],
    CLOSED:      ['CREATED'],
  },
};

export const createComplaintController = async (req, res) => {
  try {
    const { title, description, category } = req.body;
    const userId = req.user.userId;

    if (!title || !description || !category) {
      return res.status(400).json({ error: 'Title, description, and category are required' });
    }

    let imageUrl = null;
    if (req.file) {
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
      const ext = path.extname(req.file.originalname) || '.jpg';
      const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
      fs.writeFileSync(path.join(uploadDir, filename), req.file.buffer);
      imageUrl = `/uploads/${filename}`;
    }

    const complaint = await complaintService.createComplaint(title, description, category, userId, imageUrl);
    res.status(201).json(complaint);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getComplaintsController = async (req, res) => {
  try {
    const { status, category, assignedTo, createdBy } = req.query;
    const filters = {};
    if (status)     filters.status = status;
    if (category)   filters.category = category;
    if (assignedTo) filters.assignedTo = assignedTo;
    if (createdBy)  filters.createdBy = createdBy;

    const complaints = await complaintService.getComplaints(filters);
    res.json(complaints);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getComplaintByIdController = async (req, res) => {
  try {
    const complaint = await complaintService.getComplaintById(req.params.id);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found' });
    res.json(complaint);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getComplaintsByUserController = async (req, res) => {
  try {
    const complaints = await complaintService.getComplaints({ createdBy: req.user.userId });
    res.json(complaints);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getAssignedComplaintsController = async (req, res) => {
  try {
    const complaints = await complaintService.getComplaints({ assignedTo: req.user.userId });
    res.json(complaints);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const updateStatusController = async (req, res) => {
  try {
    const { id } = req.params;
    const { status: newStatus } = req.body;
    const { userId, role } = req.user;

    if (!newStatus) return res.status(400).json({ error: 'Status is required' });

    // Fetch current complaint to validate transition
    const current = await complaintService.getComplaintById(id);
    if (!current) return res.status(404).json({ error: 'Complaint not found' });

    // Residents may only update complaints they created
    if (role === 'RESIDENT' && current.createdBy !== userId) {
      return res.status(403).json({ error: 'Not authorized to update this complaint' });
    }

    // Technicians may only update complaints assigned to them
    if (role === 'TECHNICIAN' && current.assignedTo !== userId) {
      return res.status(403).json({ error: 'Not authorized to update this complaint' });
    }

    // Validate transition
    const allowed = VALID_TRANSITIONS[role]?.[current.status] || [];
    if (!allowed.includes(newStatus)) {
      return res.status(400).json({
        error: `${role} cannot transition from ${current.status} to ${newStatus}`,
      });
    }

    const updated = await complaintService.updateComplaintStatus(id, newStatus, userId);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const updateTechnicianStatsController = async (req, res) => {
  try {
    const stats = await complaintService.getTechnicianStats(req.params.technicianId);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const checkSLAController = async (req, res) => {
  try {
    await complaintService.updateSLAStatus();
    res.json({ message: 'SLA status updated' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
