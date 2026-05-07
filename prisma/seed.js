import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Clear existing data
  await prisma.complaint.deleteMany({});
  await prisma.sLAConfig.deleteMany({});
  await prisma.user.deleteMany({});

  // Create SLA Config
  await prisma.sLAConfig.createMany({
    data: [
      { category: 'electricity', hours: 2 },
      { category: 'water', hours: 3 },
      { category: 'internet', hours: 4 },
    ],
  });
  console.log('✅ SLA Config created');

  // Create Admin user
  const admin = await prisma.user.create({
    data: {
      name: 'Admin User',
      role: 'ADMIN',
      availability: JSON.stringify({
        mon: '09:00-17:00',
        tue: '09:00-17:00',
        wed: '09:00-17:00',
        thu: '09:00-17:00',
        fri: '09:00-17:00',
        sat: null,
        sun: null,
      }),
    },
  });
  console.log('✅ Admin user created');

  // Create Technicians
  const electrician = await prisma.user.create({
    data: {
      name: 'John Electrician',
      role: 'TECHNICIAN',
      skill: 'electricity',
      successRate: 85,
      availability: JSON.stringify({
        mon: '08:00-18:00',
        tue: '08:00-18:00',
        wed: '08:00-18:00',
        thu: '08:00-18:00',
        fri: '08:00-18:00',
        sat: '10:00-14:00',
        sun: null,
      }),
    },
  });

  const plumber = await prisma.user.create({
    data: {
      name: 'Mike Plumber',
      role: 'TECHNICIAN',
      skill: 'water',
      successRate: 90,
      availability: JSON.stringify({
        mon: '07:00-19:00',
        tue: '07:00-19:00',
        wed: '07:00-19:00',
        thu: '07:00-19:00',
        fri: '07:00-19:00',
        sat: null,
        sun: null,
      }),
    },
  });

  const internetTech = await prisma.user.create({
    data: {
      name: 'Sarah Internet',
      role: 'TECHNICIAN',
      skill: 'internet',
      successRate: 88,
      availability: JSON.stringify({
        mon: '09:00-17:00',
        tue: '09:00-17:00',
        wed: '09:00-17:00',
        thu: '09:00-17:00',
        fri: '09:00-17:00',
        sat: null,
        sun: null,
      }),
    },
  });

  console.log('✅ Technician users created');

  // Create Residents
  const resident1 = await prisma.user.create({
    data: {
      name: 'Alice Johnson',
      role: 'RESIDENT',
    },
  });

  const resident2 = await prisma.user.create({
    data: {
      name: 'Bob Smith',
      role: 'RESIDENT',
    },
  });

  console.log('✅ Resident users created');

  // Create sample complaints
  const now = new Date();
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const fourHoursAgo = new Date(now.getTime() - 4 * 60 * 60 * 1000);

  await prisma.complaint.createMany({
    data: [
      {
        title: 'Broken ceiling light',
        description: 'The main living room light is not working',
        category: 'electricity',
        status: 'IN_PROGRESS',
        priority: 'HIGH',
        createdBy: resident1.id,
        assignedTo: electrician.id,
        createdAt: twoHoursAgo,
        isDelayed: true,
      },
      {
        title: 'Leaking kitchen tap',
        description: 'Water is dripping from the kitchen sink',
        category: 'water',
        status: 'ASSIGNED',
        priority: 'MEDIUM',
        createdBy: resident2.id,
        assignedTo: plumber.id,
        createdAt: fourHoursAgo,
        isDelayed: true,
      },
      {
        title: 'WiFi not connecting',
        description: 'Internet connectivity issues',
        category: 'internet',
        status: 'CREATED',
        priority: 'HIGH',
        createdBy: resident1.id,
        createdAt: now,
        isDelayed: false,
      },
    ],
  });

  console.log('✅ Sample complaints created');
  console.log('🌱 Database seed completed!');
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
