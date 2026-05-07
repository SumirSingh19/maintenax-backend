import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import authRoutes from './routes/authRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import { PrismaClient } from '@prisma/client';
import * as complaintService from './services/complaintService.js';
import { appEmitter } from './utils/emitter.js';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PATCH', 'PUT'],
  },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

const prisma = new PrismaClient();

app.use('/auth', authRoutes);
app.use('/complaints', complaintRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// WebSocket: room management + relay
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join-user', (userId) => {
    socket.join(`user-${userId}`);
  });

  socket.on('join-admin', () => {
    socket.join('admin-room');
  });

  socket.on('join-complaint', (complaintId) => {
    socket.join(`complaint-${complaintId}`);
  });

  socket.on('leave-complaint', (complaintId) => {
    socket.leave(`complaint-${complaintId}`);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Broadcast from services via event emitter (avoids circular imports)
appEmitter.on('complaint:created', (data) => {
  io.to('admin-room').emit('complaint:created', data);
  if (data.assignedTo) {
    io.to(`user-${data.assignedTo}`).emit('complaint:created', data);
  }
  io.to(`user-${data.createdBy}`).emit('complaint:created', data);
});

appEmitter.on('complaint:updated', (data) => {
  io.to(`complaint-${data.id}`).emit('complaint:updated', data);
  io.to('admin-room').emit('complaint:updated', data);
  if (data.createdBy) {
    io.to(`user-${data.createdBy}`).emit('complaint:updated', data);
  }
  if (data.assignedTo) {
    io.to(`user-${data.assignedTo}`).emit('complaint:updated', data);
  }
});

// SLA check every 5 minutes
setInterval(() => {
  complaintService.updateSLAStatus().catch(console.error);
}, 5 * 60 * 1000);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`WebSocket ready`);
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});
