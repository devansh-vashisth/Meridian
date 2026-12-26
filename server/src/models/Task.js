import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [1, 'Task title cannot be empty'],
      maxlength: [200, 'Task title cannot exceed 200 characters'],
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      default: null,
    },
    subjectName: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: [60, 'Subject name cannot exceed 60 characters'],
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    pomodoros: {
      type: Number,
      default: 2,
      min: [1, 'Pomodoros must be at least 1'],
      max: [50, 'Pomodoros cannot exceed 50'],
    },
    completedPomodoros: {
      type: Number,
      default: 0,
      min: [0, 'Completed pomodoros cannot be negative'],
    },
    dueDate: {
      type: String,
      default: '',
      trim: true,
      maxlength: [40, 'Due date string is too long'],
    },
    done: {
      type: Boolean,
      default: false,
    },
    clientTaskId: {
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
        return ret;
      },
    },
  }
);

taskSchema.index({ userId: 1, createdAt: -1 });
taskSchema.index(
  { userId: 1, clientTaskId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientTaskId: { $type: 'string' } },
  }
);

const Task = mongoose.model('Task', taskSchema);

export default Task;
