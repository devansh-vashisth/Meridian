import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'test') {
    return 'focusclock-test-only-jwt-secret';
  }
  throw new Error('JWT_SECRET environment variable is not set.');
};

export const signToken = (user) => {
  const userId = user._id ? user._id.toString() : user.id;
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';

  return jwt.sign(
    {
      sub: userId,
      username: user.username,
    },
    getJwtSecret(),
    { expiresIn }
  );
};

export const verifyToken = (token) => jwt.verify(token, getJwtSecret());

const extractBearerToken = (req) => {
  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
};

export const requireAuth = async (req, res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        status: 401,
        message: 'Authentication required. Please sign in.',
      });
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch {
      return res.status(401).json({
        success: false,
        status: 401,
        message: 'Invalid or expired authentication token.',
      });
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({
        success: false,
        status: 401,
        message: 'User account no longer exists.',
      });
    }

    req.user = user;
    req.userId = user._id.toString();
    return next();
  } catch (err) {
    return next(err);
  }
};

export const optionalAuth = async (req, _res, next) => {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      req.userId = null;
      return next();
    }

    try {
      const decoded = verifyToken(token);
      const user = await User.findById(decoded.sub);
      req.user = user || null;
      req.userId = user ? user._id.toString() : null;
    } catch {
      req.user = null;
      req.userId = null;
    }

    return next();
  } catch (err) {
    return next(err);
  }
};
