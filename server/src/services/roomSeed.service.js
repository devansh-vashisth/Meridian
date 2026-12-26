import StudyRoom from '../models/StudyRoom.js';

export const DEFAULT_PUBLIC_ROOMS = [
  {
    name: 'Silent Deep Work',
    description:
      'Quiet accountability desk for deep, uninterrupted focus sessions with zero distractions.',
    category: 'Silent',
    isPrivate: false,
    inviteCode: 'PUBSIL01',
    hostId: null,
    memberIds: [],
    timerMode: 'individual',
    maxParticipants: 50,
    isSystemSeed: true,
  },
  {
    name: 'Lofi Study Lounge',
    description:
      'Calm, steady study room for reading, structured note-taking, and regular Pomodoro blocks.',
    category: 'Lofi',
    isPrivate: false,
    inviteCode: 'PUBLOF02',
    hostId: null,
    memberIds: [],
    timerMode: 'individual',
    maxParticipants: 50,
    isSystemSeed: true,
  },
  {
    name: 'STEM Problem Solving',
    description:
      'Focused workspace for mathematics, computer science, physics sets, and engineering labs.',
    category: 'STEM',
    isPrivate: false,
    inviteCode: 'PUBSTM03',
    hostId: null,
    memberIds: [],
    timerMode: 'individual',
    maxParticipants: 40,
    isSystemSeed: true,
  },
  {
    name: 'Exam Sprint Room',
    description:
      'High-focus revision desk for timed practice exams, flashcard sprints, and topic reviews.',
    category: 'Exam',
    isPrivate: false,
    inviteCode: 'PUBEXM04',
    hostId: null,
    memberIds: [],
    timerMode: 'individual',
    maxParticipants: 40,
    isSystemSeed: true,
  },
];

let seedingPromise = null;

/**
 * Idempotently seeds the 4 default Public Community Rooms if no system-seeded rooms exist.
 */
export const seedDefaultRooms = async () => {
  if (seedingPromise) return seedingPromise;

  seedingPromise = (async () => {
    try {
      const existingCount = await StudyRoom.countDocuments({ isSystemSeed: true });
      if (existingCount > 0) return existingCount;

      for (const roomDef of DEFAULT_PUBLIC_ROOMS) {
        await StudyRoom.findOneAndUpdate(
          { inviteCode: roomDef.inviteCode },
          { $setOnInsert: roomDef },
          { upsert: true, new: true }
        );
      }
      return DEFAULT_PUBLIC_ROOMS.length;
    } finally {
      seedingPromise = null;
    }
  })();

  return seedingPromise;
};
