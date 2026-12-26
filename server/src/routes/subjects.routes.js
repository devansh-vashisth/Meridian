import { Router } from 'express';
import mongoose from 'mongoose';
import Subject from '../models/Subject.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

/**
 * GET /api/v1/subjects
 */
router.get('/', async (req, res, next) => {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    const filter = { userId: req.user._id };
    if (!includeArchived) {
      filter.isArchived = { $ne: true };
    }

    const subjects = await Subject.find(filter).sort({ createdAt: 1 });
    return res.status(200).json({
      success: true,
      data: {
        subjects: subjects.map((s) => s.toJSON()),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/subjects
 */
router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const color = String(req.body.color || '#2563eb').trim();
    const clientSubjectId = req.body.clientSubjectId
      ? String(req.body.clientSubjectId).trim()
      : undefined;

    if (!name) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Subject name is required.',
      });
    }

    // Idempotent match by clientSubjectId
    if (clientSubjectId) {
      const existingByClient = await Subject.findOne({
        userId: req.user._id,
        clientSubjectId,
      });
      if (existingByClient) {
        return res.status(200).json({
          success: true,
          data: { subject: existingByClient.toJSON(), deduplicated: true },
        });
      }
    }

    // Case-insensitive duplicate check for active subjects
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const duplicate = await Subject.findOne({
      userId: req.user._id,
      isArchived: { $ne: true },
      name: { $regex: new RegExp(`^${escaped}$`, 'i') },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        status: 409,
        message: `Subject "${duplicate.name}" already exists.`,
      });
    }

    const doc = {
      userId: req.user._id,
      name,
      color,
    };
    if (clientSubjectId) doc.clientSubjectId = clientSubjectId;

    const subject = await Subject.create(doc);

    return res.status(201).json({
      success: true,
      data: {
        subject: subject.toJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/v1/subjects/:id
 */
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid subject id.',
      });
    }

    const subject = await Subject.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!subject) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Subject not found.',
      });
    }

    if (req.body.name !== undefined) {
      const nextName = String(req.body.name).trim();
      if (!nextName) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Subject name cannot be empty.',
        });
      }
      subject.name = nextName;
    }

    if (req.body.color !== undefined) {
      subject.color = String(req.body.color).trim() || '#2563eb';
    }

    if (req.body.isArchived !== undefined) {
      subject.isArchived = Boolean(req.body.isArchived);
    }

    await subject.save();

    return res.status(200).json({
      success: true,
      data: {
        subject: subject.toJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/v1/subjects/:id
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid subject id.',
      });
    }

    const deleted = await Subject.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Subject not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        deletedId: deleted._id.toString(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
