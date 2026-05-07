import * as authService from '../services/authService.js';

export const loginController = async (req, res) => {
  try {
    const { name, role, skill } = req.body;

    if (!name || !role) {
      return res.status(400).json({ error: 'Name and role are required' });
    }

    const result = await authService.login(name, role, skill);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const refreshTokenController = async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token is required' });
    }

    const result = await authService.refreshAccessToken(refreshToken);
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

export const getUserController = async (req, res) => {
  try {
    const userId = req.user.userId;
    const user = await authService.getUserById(userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const updateAvailabilityController = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { availability } = req.body;

    if (!availability) {
      return res.status(400).json({ error: 'Availability is required' });
    }

    const updated = await authService.updateUserAvailability(userId, availability);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getTechniciansController = async (req, res) => {
  try {
    const technicians = await authService.getTechnicians();
    res.json(technicians);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
