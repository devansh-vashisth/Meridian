import crypto from 'crypto';
import mongoose from 'mongoose';

const FRIEND_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const privacySchema = new mongoose.Schema(
  {
    visibility: {
      type: String,
      enum: ['public', 'friends_only', 'private'],
      default: 'friends_only',
    },
    showStreak: { type: Boolean, default: true },
    showTotalTime: { type: Boolean, default: true },
    showSubjectBreakdown: { type: Boolean, default: true },
    showCurrentSubject: { type: Boolean, default: true },
    showPlannerSummary: { type: Boolean, default: false },
  },
  { _id: false }
);

const timerSettingsSchema = new mongoose.Schema(
  {
    pomodoroMinutes: { type: Number, default: 25, min: 1, max: 180 },
    shortBreakMinutes: { type: Number, default: 5, min: 1, max: 60 },
    longBreakMinutes: { type: Number, default: 15, min: 1, max: 90 },
    longBreakInterval: { type: Number, default: 4, min: 1, max: 12 },
    autoStartBreaks: { type: Boolean, default: false },
    autoStartPomodoros: { type: Boolean, default: false },
    soundAlerts: { type: Boolean, default: true },
    soundChoice: {
      type: String,
      enum: ['bell', 'digital', 'bell2'],
      default: 'bell',
    },
    desktopNotify: { type: Boolean, default: false },
    use24Hour: { type: Boolean, default: false },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [1, 'Name cannot be empty'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      lowercase: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [24, 'Username cannot exceed 24 characters'],
      match: [
        /^[a-z0-9_]+$/,
        'Username may only contain lowercase letters, numbers, and underscores',
      ],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    fieldOfStudy: {
      type: String,
      default: '',
      trim: true,
      maxlength: [100, 'Field of study cannot exceed 100 characters'],
    },
    institution: {
      type: String,
      default: '',
      trim: true,
      maxlength: [120, 'Institution cannot exceed 120 characters'],
    },
    dailyGoalHours: {
      type: Number,
      default: 4,
      min: [0.5, 'Daily goal must be at least 0.5 hours'],
      max: [24, 'Daily goal cannot exceed 24 hours'],
    },
    friendCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    privacy: {
      type: privacySchema,
      default: () => ({}),
    },
    timerSettings: {
      type: timerSettingsSchema,
      default: () => ({}),
    },
  },
  {
    timestamps: true,
  }
);

userSchema.statics.generateFriendCode = function generateFriendCode() {
  const bytes = crypto.randomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += FRIEND_CODE_ALPHABET[bytes[i] % FRIEND_CODE_ALPHABET.length];
  }
  return `FC-${suffix}`;
};

userSchema.statics.generateUniqueFriendCode = async function generateUniqueFriendCode() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const code = this.generateFriendCode();
    const exists = await this.exists({ friendCode: code });
    if (!exists) return code;
  }
  const fallback = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
  return `FC-${fallback}`;
};

userSchema.statics.suggestUniqueUsername = async function suggestUniqueUsername(seedText) {
  let base = String(seedText || 'student')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');

  if (base.length < 3) {
    base = `${base || 'user'}_fc`;
  }
  base = base.slice(0, 18);

  if (!(await this.exists({ username: base }))) {
    return base;
  }

  for (let attempt = 0; attempt < 15; attempt += 1) {
    const suffix = String(crypto.randomInt(100, 9999));
    const candidate = `${base.slice(0, 24 - suffix.length - 1)}_${suffix}`;
    if (!(await this.exists({ username: candidate }))) {
      return candidate;
    }
  }

  return `user_${crypto.randomBytes(4).toString('hex')}`;
};

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const id = this._id.toString();
  const privacy = this.privacy?.toObject ? this.privacy.toObject() : this.privacy || {};
  const timerSettings = this.timerSettings?.toObject
    ? this.timerSettings.toObject()
    : this.timerSettings || {};

  return {
    id,
    _id: id,
    name: this.name,
    email: this.email,
    username: this.username,
    fieldOfStudy: this.fieldOfStudy || '',
    institution: this.institution || '',
    dailyGoalHours: this.dailyGoalHours ?? 4,
    friendCode: this.friendCode,
    privacy: {
      visibility: privacy.visibility || 'friends_only',
      showStreak: privacy.showStreak ?? true,
      showTotalTime: privacy.showTotalTime ?? true,
      showSubjectBreakdown: privacy.showSubjectBreakdown ?? true,
      showCurrentSubject: privacy.showCurrentSubject ?? true,
      showPlannerSummary: privacy.showPlannerSummary ?? false,
    },
    timerSettings: {
      pomodoroMinutes: timerSettings.pomodoroMinutes ?? 25,
      shortBreakMinutes: timerSettings.shortBreakMinutes ?? 5,
      longBreakMinutes: timerSettings.longBreakMinutes ?? 15,
      longBreakInterval: timerSettings.longBreakInterval ?? 4,
      autoStartBreaks: timerSettings.autoStartBreaks ?? false,
      autoStartPomodoros: timerSettings.autoStartPomodoros ?? false,
      soundAlerts: timerSettings.soundAlerts ?? true,
      soundChoice: timerSettings.soundChoice || 'bell',
      desktopNotify: timerSettings.desktopNotify ?? false,
      use24Hour: timerSettings.use24Hour ?? false,
    },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

userSchema.methods.toPublicProfile = function toPublicProfile() {
  const id = this._id.toString();
  return {
    id,
    _id: id,
    name: this.name,
    username: this.username,
    fieldOfStudy: this.fieldOfStudy || '',
    institution: this.institution || '',
    dailyGoalHours: this.dailyGoalHours ?? 4,
    friendCode: this.friendCode,
    visibility: this.privacy?.visibility || 'friends_only',
  };
};

const User = mongoose.model('User', userSchema);

export default User;
