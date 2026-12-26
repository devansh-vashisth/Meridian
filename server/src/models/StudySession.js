import mongoose from 'mongoose';

const studySessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      default: null,
    },
    subjectName: {
      type: String,
      required: true,
      trim: true,
      default: 'General',
      maxlength: [60, 'Subject name cannot exceed 60 characters'],
    },
    subjectColor: {
      type: String,
      default: '#475569',
      trim: true,
      maxlength: [30, 'Subject color is too long'],
    },
    mode: {
      type: String,
      enum: ['pomodoro', 'timer', 'stopwatch'],
      default: 'pomodoro',
    },
    durationSeconds: {
      type: Number,
      required: [true, 'Session duration is required'],
      min: [60, 'Session duration must be at least 60 seconds'],
      max: [86400, 'Session duration cannot exceed 24 hours'],
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      default: null,
    },
    taskTitle: {
      type: String,
      default: '',
      trim: true,
      maxlength: [200, 'Task title cannot exceed 200 characters'],
    },
    startedAt: {
      type: Date,
      required: true,
    },
    endedAt: {
      type: Date,
      required: true,
    },
    completed: {
      type: Boolean,
      default: true,
    },
    clientSessionId: {
      type: String,
      trim: true,
      default: undefined,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret) => {
        ret.id = ret._id.toString();
        ret._id = ret._id.toString();
        if (ret.userId) ret.userId = ret.userId.toString();
        if (ret.subjectId) ret.subjectId = ret.subjectId.toString();
        if (ret.taskId) ret.taskId = ret.taskId.toString();
        return ret;
      },
    },
  }
);

studySessionSchema.index({ userId: 1, startedAt: -1 });
studySessionSchema.index(
  { userId: 1, clientSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientSessionId: { $type: 'string' } },
  }
);

const StudySession = mongoose.model('StudySession', studySessionSchema);

export default StudySession;
