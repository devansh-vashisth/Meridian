import crypto from 'crypto';
import mongoose from 'mongoose';

const INVITE_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const syncedTimerStateSchema = new mongoose.Schema(
  {
    phase: {
      type: String,
      enum: ['pomodoro', 'shortBreak', 'longBreak'],
      default: 'pomodoro',
    },
    durationSeconds: {
      type: Number,
      default: 1500,
      min: [60, 'Duration must be at least 60 seconds'],
    },
    running: {
      type: Boolean,
      default: false,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    pausedRemainingSeconds: {
      type: Number,
      default: 1500,
      min: 0,
    },
  },
  { _id: false }
);

const studyRoomSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Room name is required'],
      trim: true,
      minlength: [2, 'Room name must be at least 2 characters'],
      maxlength: [80, 'Room name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [300, 'Description cannot exceed 300 characters'],
    },
    category: {
      type: String,
      enum: ['Silent', 'Lofi', 'STEM', 'Exam', 'Custom'],
      default: 'Custom',
    },
    isPrivate: {
      type: Boolean,
      default: true,
    },
    inviteCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    memberIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    timerMode: {
      type: String,
      enum: ['individual', 'synced_pomodoro'],
      default: 'individual',
    },
    syncedTimerState: {
      type: syncedTimerStateSchema,
      default: () => ({}),
    },
    maxParticipants: {
      type: Number,
      default: 25,
      min: [2, 'Room must allow at least 2 participants'],
      max: [100, 'Room cannot exceed 100 participants'],
    },
    isSystemSeed: {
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
        return ret;
      },
    },
  }
);

studyRoomSchema.index({ isPrivate: 1, createdAt: -1 });
studyRoomSchema.index({ memberIds: 1 });
studyRoomSchema.index({ isSystemSeed: 1 });

studyRoomSchema.statics.generateInviteCode = function generateInviteCode() {
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += INVITE_CODE_ALPHABET[bytes[i] % INVITE_CODE_ALPHABET.length];
  }
  return code;
};

studyRoomSchema.statics.generateUniqueInviteCode = async function generateUniqueInviteCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = this.generateInviteCode();
    const exists = await this.exists({ inviteCode: code });
    if (!exists) return code;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase();
};

const StudyRoom = mongoose.model('StudyRoom', studyRoomSchema);

export default StudyRoom;
