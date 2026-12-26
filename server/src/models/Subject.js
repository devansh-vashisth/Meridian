import mongoose from 'mongoose';

const subjectSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Subject name is required'],
      trim: true,
      minlength: [1, 'Subject name cannot be empty'],
      maxlength: [60, 'Subject name cannot exceed 60 characters'],
    },
    color: {
      type: String,
      default: '#2563eb',
      trim: true,
      maxlength: [30, 'Color value is too long'],
    },
    clientSubjectId: {
      type: String,
      trim: true,
      default: undefined,
    },
    isArchived: {
      type: Boolean,
      default: false,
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
        return ret;
      },
    },
  }
);

subjectSchema.index({ userId: 1, name: 1 });
subjectSchema.index(
  { userId: 1, clientSubjectId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientSubjectId: { $type: 'string' } },
  }
);

export const DEFAULT_SUBJECTS = [
  { name: 'Mathematics', color: '#2563eb' },
  { name: 'Computer Science', color: '#0891b2' },
  { name: 'Physics', color: '#7c3aed' },
  { name: 'General', color: '#475569' },
];

const Subject = mongoose.model('Subject', subjectSchema);

export default Subject;
