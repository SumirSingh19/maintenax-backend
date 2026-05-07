import { PrismaClient } from '@prisma/client';
import { appEmitter } from '../utils/emitter.js';

const prisma = new PrismaClient();

const SLA_MINUTES = {
  electricity: 120, // 2 hours
  water:       180, // 3 hours
  internet:    240, // 4 hours
};

// ──────────────────────────────────────────────
//  Helpers
// ──────────────────────────────────────────────

const minutesElapsed = (createdAt) => {
  return (Date.now() - new Date(createdAt).getTime()) / 60000;
};

const isDelayed = (createdAt, category) => {
  const threshold = SLA_MINUTES[category] ?? 120;
  return minutesElapsed(createdAt) > threshold;
};

const slaInfo = (complaint) => {
  const totalMinutes = SLA_MINUTES[complaint.category] ?? 120;
  const elapsed = minutesElapsed(complaint.createdAt);
  const remaining = Math.max(0, totalMinutes - elapsed);
  return {
    slaMinutes: totalMinutes,
    minutesElapsed: Math.round(elapsed),
    minutesRemaining: Math.round(remaining),
    hoursElapsed: parseFloat((elapsed / 60).toFixed(1)),
    timeRemaining: parseFloat((remaining / 60).toFixed(1)),
  };
};

const getDayName = (dayIndex) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][dayIndex];

const formatTime = (date) => {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
};

const isTechAvailableNow = (tech) => {
  if (!tech.availability) return true;
  try {
    const avail = JSON.parse(tech.availability);
    const slot = avail[getDayName(new Date().getDay())];
    if (!slot) return false;
    const [start, end] = slot.split('-');
    const now = formatTime(new Date());
    return now >= start && now <= end;
  } catch {
    return true;
  }
};

const withSLA = (complaint) => ({
  ...complaint,
  ...slaInfo(complaint),
});

// ──────────────────────────────────────────────
//  Smart Auto-Assignment
//  Priority: availability + skill → success rate → active load → round-robin tie-break
// ──────────────────────────────────────────────

export const autoAssignTechnician = async (category) => {
  const technicians = await prisma.user.findMany({
    where: { role: 'TECHNICIAN' },
    include: {
      complaintsAssigned: {
        where: { status: { in: ['ASSIGNED', 'IN_PROGRESS'] } },
      },
    },
  });

  if (!technicians.length) return null;

  const skillMatch = (t) => !t.skill || t.skill === category;
  const score = (t) => {
    // Lower is better for sorting ascending
    const loadPenalty = t.complaintsAssigned.length * 10;
    const ratePenalty = (100 - (t.successRate ?? 0)); // high rate = lower penalty
    return loadPenalty + ratePenalty;
  };

  // Tier 1: available NOW + skill match
  const tier1 = technicians.filter((t) => skillMatch(t) && isTechAvailableNow(t));
  if (tier1.length) return tier1.sort((a, b) => score(a) - score(b))[0];

  // Tier 2: available NOW, any skill (fallback generalist)
  const tier2 = technicians.filter((t) => isTechAvailableNow(t));
  if (tier2.length) return tier2.sort((a, b) => score(a) - score(b))[0];

  // Tier 3: skill match, currently off-shift (will handle when back)
  const tier3 = technicians.filter(skillMatch);
  if (tier3.length) return tier3.sort((a, b) => score(a) - score(b))[0];

  // Tier 4: round-robin across all technicians
  return technicians.sort((a, b) => score(a) - score(b))[0];
};

// ──────────────────────────────────────────────
//  CRUD
// ──────────────────────────────────────────────

export const createComplaint = async (title, description, category, createdBy, imageUrl = null) => {
  const complaint = await prisma.complaint.create({
    data: { title, description, category, createdBy, imageUrl, status: 'CREATED' },
    include: {
      creator:             { select: { id: true, name: true, role: true } },
      assignedTechnician:  { select: { id: true, name: true, skill: true, successRate: true } },
    },
  });

  const tech = await autoAssignTechnician(category);
  let result = complaint;

  if (tech) {
    result = await prisma.complaint.update({
      where: { id: complaint.id },
      data:  { assignedTo: tech.id, status: 'ASSIGNED' },
      include: {
        creator:            { select: { id: true, name: true, role: true } },
        assignedTechnician: { select: { id: true, name: true, skill: true, successRate: true } },
      },
    });
  }

  const enriched = withSLA(result);
  appEmitter.emit('complaint:created', enriched);
  return enriched;
};

export const getComplaints = async (filters = {}) => {
  const where = {};
  if (filters.status)     where.status    = filters.status;
  if (filters.category)   where.category  = filters.category;
  if (filters.assignedTo) where.assignedTo = filters.assignedTo;
  if (filters.createdBy)  where.createdBy  = filters.createdBy;

  const complaints = await prisma.complaint.findMany({
    where,
    include: {
      creator:            { select: { id: true, name: true, role: true } },
      assignedTechnician: { select: { id: true, name: true, skill: true, successRate: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return complaints.map(withSLA);
};

export const getComplaintById = async (complaintId) => {
  const complaint = await prisma.complaint.findUnique({
    where: { id: complaintId },
    include: {
      creator:            { select: { id: true, name: true, role: true } },
      assignedTechnician: { select: { id: true, name: true, skill: true, successRate: true } },
    },
  });
  return complaint ? withSLA(complaint) : null;
};

export const updateComplaintStatus = async (complaintId, newStatus) => {
  const data = { status: newStatus };
  if (newStatus === 'RESOLVED') data.resolvedAt = new Date();

  const updated = await prisma.complaint.update({
    where: { id: complaintId },
    data,
    include: {
      creator:            { select: { id: true, name: true, role: true } },
      assignedTechnician: { select: { id: true, name: true, skill: true, successRate: true } },
    },
  });

  // On reopen OR admin force-assign: run auto-assignment
  if (newStatus === 'CREATED' || (newStatus === 'ASSIGNED' && !updated.assignedTo)) {
    const tech = await autoAssignTechnician(updated.category);
    if (tech) {
      const reassigned = await prisma.complaint.update({
        where: { id: complaintId },
        data:  { assignedTo: tech.id, status: 'ASSIGNED' },
        include: {
          creator:            { select: { id: true, name: true, role: true } },
          assignedTechnician: { select: { id: true, name: true, skill: true, successRate: true } },
        },
      });
      const enriched = withSLA(reassigned);
      appEmitter.emit('complaint:updated', enriched);
      if (updated.assignedTo) getTechnicianStats(updated.assignedTo).catch(() => {});
      if (tech.id)            getTechnicianStats(tech.id).catch(() => {});
      return enriched;
    }
  }

  // After resolution, recalculate technician success rate
  if ((newStatus === 'RESOLVED' || newStatus === 'CLOSED') && updated.assignedTo) {
    getTechnicianStats(updated.assignedTo).catch(() => {});
  }

  const enriched = withSLA(updated);
  appEmitter.emit('complaint:updated', enriched);
  return enriched;
};

export const updateSLAStatus = async () => {
  const active = await prisma.complaint.findMany({
    where: { status: { in: ['CREATED', 'ASSIGNED', 'IN_PROGRESS'] } },
  });

  await Promise.all(
    active.map((c) =>
      prisma.complaint.update({
        where: { id: c.id },
        data:  { isDelayed: isDelayed(c.createdAt, c.category) },
      })
    )
  );
};

export const getTechnicianStats = async (technicianId) => {
  const complaints = await prisma.complaint.findMany({ where: { assignedTo: technicianId } });
  const resolved   = complaints.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length;
  const rate       = complaints.length ? Math.round((resolved / complaints.length) * 100) : 0;

  await prisma.user.update({
    where: { id: technicianId },
    data:  { successRate: rate },
  });

  return {
    totalComplaints: complaints.length,
    resolved,
    pending: complaints.filter((c) => ['ASSIGNED', 'IN_PROGRESS'].includes(c.status)).length,
    successRate: rate,
  };
};
