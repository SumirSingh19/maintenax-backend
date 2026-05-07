import { PrismaClient } from '@prisma/client';
import { generateToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt.js';

const prisma = new PrismaClient();

export const login = async (name, role, skill = null) => {
  try {
    // Check if user exists
    let user = await prisma.user.findFirst({
      where: {
        name,
        role,
      },
    });

    // Create user if doesn't exist
    if (!user) {
      user = await prisma.user.create({
        data: {
          name,
          role,
          skill,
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
    }

    const accessToken = generateToken(user.id, user.role);
    const refreshToken = generateRefreshToken(user.id, user.role);

    return {
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        skill: user.skill,
      },
      accessToken,
      refreshToken,
    };
  } catch (error) {
    throw new Error('Login failed: ' + error.message);
  }
};

export const refreshAccessToken = async (refreshToken) => {
  try {
    // Verify refresh token
    const decoded = await verifyRefreshToken(refreshToken);
    
    if (!decoded) {
      throw new Error('Invalid refresh token');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    const newAccessToken = generateToken(user.id, user.role);
    
    return {
      accessToken: newAccessToken,
    };
  } catch (error) {
    throw new Error('Token refresh failed: ' + error.message);
  }
};

export const getUserById = async (userId) => {
  return await prisma.user.findUnique({
    where: { id: userId },
  });
};

export const updateUserAvailability = async (userId, availability) => {
  return await prisma.user.update({
    where: { id: userId },
    data: {
      availability: JSON.stringify(availability),
    },
  });
};

export const getTechnicians = async () => {
  return await prisma.user.findMany({
    where: {
      role: 'TECHNICIAN',
    },
    select: {
      id: true,
      name: true,
      skill: true,
      availability: true,
      successRate: true,
    },
  });
};
