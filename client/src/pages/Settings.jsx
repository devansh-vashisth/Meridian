import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Clock,
  BookOpen,
  Bell,
  Shield,
  Save,
  Check,
  Plus,
  Pencil,
  Trash2,
  X,
  Volume2,
  HardDrive,
  Cloud,
  Copy,
  Globe,
  Users,
  Lock,
  AlertTriangle,
  ArrowRight,
  AtSign,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import { useStudy } from '../context/StudyContext'
import { useAuth, LOCAL_STUDY_KEYS } from '../context/AuthContext'
import { playChime } from '../utils/audioChime'

const SUBJECT_PALETTE = [
  { name: 'Cobalt', hex: '#2563eb' },
  { name: 'Cyan', hex: '#0891b2' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Slate', hex: '#475569' },
]

const TABS = [
  { id: 'timer', label: 'Timer & Goals', icon: Clock },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'alerts', label: 'Sound & Alerts', icon: Bell },
  { id: 'profile', label: 'Profile & Privacy', icon: Shield },
]

const CHIME_OPTIONS = [
  {
    id: 'bell',
    name: 'Tibetan Singing Bowl',
    description: 'Warm harmonic chime with a smooth resonant decay.',
  },
  {
    id: 'digital',
    name: 'Soft Electronic Chime',
    description: 'Clean two-tone ping for crisp interval transitions.',
  },
  {
    id: 'bell2',
    name: 'Classic Dual Bell',
    description: 'Traditional double-strike studio bell alert.',
  },
]

const VISIBILITY_OPTIONS = [
  {
    id: 'public',
    title: 'Public',
    description:
      'Discoverable in public search. Friends and viewers see only the metrics you enable below.',
    icon: Globe,
  },
  {
    id: 'friends_only',
    title: 'Friends Only',
    description:
      'Hidden from public search. Only accepted friends can view your enabled dashboard metrics.',
    icon: Users,
  },
  {
    id: 'private',
    title: 'Private',
    description:
      'Hidden from public search, friend dashboards, and leaderboards. Study in complete privacy.',
    icon: Lock,
  },
]

const PRIVACY_TOGGLES = [
  {
    key: 'showStreak',
    label: 'Study Streak',
    description: 'Share your current and best consecutive day streak.',
  },
  {
    key: 'showTotalTime',
    label: 'Total & Weekly Study Time',
    description: 'Include your logged study hours on your profile and weekly leaderboard.',
  },
  {
    key: 'showSubjectBreakdown',
    label: 'Subject Breakdown',
    description: 'Display which subjects you studied and how time is distributed.',
  },
  {
    key: 'showCurrentSubject',
    label: 'Live Current Subject',
    description: 'Show friends what subject you are actively studying right now.',
  },
  {
    key: 'showPlannerSummary',
    label: 'Planner Summary',
    description: 'Share high-level task completion counts from your Study Planner.',
  },
]

const FIELD_SUGGESTIONS = [
  'Computer Science',
  'Mathematics',
  'Physics',
  'Engineering',
  'Medicine & Biology',
  'Law & Humanities',
  'Business & Finance',
  'General Studies',
]

function ToggleSwitch({ id, checked, onChange, label, description, disabled = false }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className={`text-sm font-semibold block ${
            disabled ? 'text-slate-400' : 'text-slate-900 cursor-pointer'
          }`}
        >
          {label}
        </label>
        {description && (
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600 focus-visible:ring-offset-2 disabled:opacity-45 disabled:cursor-not-allowed ${
          checked
            ? 'bg-primary-600 border-primary-600'
            : 'bg-slate-200 border-slate-200'
        }`}
      >
        <span
          aria-hidden="true"
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-hairline transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  )
}

export default function Settings() {
  const {
    mode,
    subjects,
    settings,
    updateSettings,
    addSubject,
    updateSubject,
    deleteSubject,
    addToast,
  } = useStudy()
  const { user, isAuthenticated, updateProfile, updatePrivacy } = useAuth()

  const [activeTab, setActiveTab] = useState('timer')

  // Tab 1: Timer & Goals draft
  const [pomodoroMinutes, setPomodoroMinutes] = useState(settings.pomodoroMinutes)
  const [shortBreakMinutes, setShortBreakMinutes] = useState(settings.shortBreakMinutes)
  const [longBreakMinutes, setLongBreakMinutes] = useState(settings.longBreakMinutes)
  const [longBreakInterval, setLongBreakInterval] = useState(settings.longBreakInterval)
  const [dailyGoalHours, setDailyGoalHours] = useState(settings.dailyGoalHours)
  const [autoStartBreaks, setAutoStartBreaks] = useState(Boolean(settings.autoStartBreaks))
  const [autoStartPomodoros, setAutoStartPomodoros] = useState(Boolean(settings.autoStartPomodoros))
  const [use24Hour, setUse24Hour] = useState(Boolean(settings.use24Hour))
  const [savingTimer, setSavingTimer] = useState(false)

  // Tab 2: Subjects manager state
  const [newSubjName, setNewSubjName] = useState('')
  const [newSubjColor, setNewSubjColor] = useState(SUBJECT_PALETTE[0].hex)
  const [addingSubj, setAddingSubj] = useState(false)
  const [editingSubjId, setEditingSubjId] = useState(null)
  const [editSubjName, setEditSubjName] = useState('')
  const [editSubjColor, setEditSubjColor] = useState(SUBJECT_PALETTE[0].hex)
  const [savingSubj, setSavingSubj] = useState(false)

  // Tab 3: Sound & Alerts draft
  const [soundAlerts, setSoundAlerts] = useState(Boolean(settings.soundAlerts))
  const [soundChoice, setSoundChoice] = useState(settings.soundChoice || 'bell')
  const [desktopNotify, setDesktopNotify] = useState(Boolean(settings.desktopNotify))
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  )
  const [savingAlerts, setSavingAlerts] = useState(false)

  // Tab 4: Profile & Privacy draft
  const [profileName, setProfileName] = useState('')
  const [profileUsername, setProfileUsername] = useState('')
  const [profileField, setProfileField] = useState('')
  const [profileInstitution, setProfileInstitution] = useState('')
  const [profileError, setProfileError] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  const [visibility, setVisibility] = useState('friends_only')
  const [privacyFlags, setPrivacyFlags] = useState({
    showStreak: true,
    showTotalTime: true,
    showSubjectBreakdown: true,
    showCurrentSubject: true,
    showPlannerSummary: false,
  })
  const [savingPrivacy, setSavingPrivacy] = useState(false)

  // Danger zone reset confirmation (Personal Mode)
  const [confirmReset, setConfirmReset] = useState(false)

  // Sync Timer & Sound drafts when StudyContext settings hydrate/update
  useEffect(() => {
    setPomodoroMinutes(settings.pomodoroMinutes ?? 25)
    setShortBreakMinutes(settings.shortBreakMinutes ?? 5)
    setLongBreakMinutes(settings.longBreakMinutes ?? 15)
    setLongBreakInterval(settings.longBreakInterval ?? 4)
    setDailyGoalHours(settings.dailyGoalHours ?? 4)
    setAutoStartBreaks(Boolean(settings.autoStartBreaks))
    setAutoStartPomodoros(Boolean(settings.autoStartPomodoros))
    setUse24Hour(Boolean(settings.use24Hour))
    setSoundAlerts(Boolean(settings.soundAlerts))
    setSoundChoice(settings.soundChoice || 'bell')
    setDesktopNotify(Boolean(settings.desktopNotify))
  }, [settings])

  // Sync Profile & Privacy drafts when AuthContext user loads/updates
  useEffect(() => {
    if (!user) return
    setProfileName(user.name || '')
    setProfileUsername(user.username || '')
    setProfileField(user.fieldOfStudy || '')
    setProfileInstitution(user.institution || '')
    setVisibility(user.privacy?.visibility || 'friends_only')
    setPrivacyFlags({
      showStreak: user.privacy?.showStreak ?? true,
      showTotalTime: user.privacy?.showTotalTime ?? true,
      showSubjectBreakdown: user.privacy?.showSubjectBreakdown ?? true,
      showCurrentSubject: user.privacy?.showCurrentSubject ?? true,
      showPlannerSummary: user.privacy?.showPlannerSummary ?? false,
    })
  }, [user])

  // ─── Handlers: Tab 1 (Timer & Goals) ─────────────────────────
  const handleSaveTimerSettings = async (e) => {
    e.preventDefault()
    setSavingTimer(true)
    try {
      const payload = {
        pomodoroMinutes: Math.max(1, Math.min(180, Math.round(Number(pomodoroMinutes) || 25))),
        shortBreakMinutes: Math.max(1, Math.min(60, Math.round(Number(shortBreakMinutes) || 5))),
        longBreakMinutes: Math.max(1, Math.min(90, Math.round(Number(longBreakMinutes) || 15))),
        longBreakInterval: Math.max(1, Math.min(12, Math.round(Number(longBreakInterval) || 4))),
        dailyGoalHours: Math.max(0.5, Math.min(24, Number(dailyGoalHours) || 4)),
        autoStartBreaks,
        autoStartPomodoros,
        use24Hour,
      }
      await updateSettings(payload)
      addToast({
        title: 'Timer preferences saved',
        description: isAuthenticated
          ? 'Updated locally and synced to your cloud account.'
          : 'Saved to this browser.',
        variant: 'success',
        duration: 3000,
      })
    } finally {
      setSavingTimer(false)
    }
  }

  // ─── Handlers: Tab 2 (Subjects) ──────────────────────────────
  const handleAddSubject = async (e) => {
    e.preventDefault()
    const clean = newSubjName.trim()
    if (!clean || addingSubj) return
    setAddingSubj(true)
    try {
      await addSubject({ name: clean, color: newSubjColor })
      setNewSubjName('')
      addToast({
        title: 'Subject added',
        description: `${clean} is ready in Focus Hub and Planner.`,
        variant: 'success',
        duration: 2800,
      })
    } catch {
      // Handled by StudyContext
    } finally {
      setAddingSubj(false)
    }
  }

  const startEditingSubject = (subj) => {
    setEditingSubjId(subj.id)
    setEditSubjName(subj.name)
    setEditSubjColor(subj.color || SUBJECT_PALETTE[0].hex)
  }

  const handleSaveSubjectEdit = async (e) => {
    e.preventDefault()
    const clean = editSubjName.trim()
    if (!clean || !editingSubjId || savingSubj) return
    setSavingSubj(true)
    try {
      await updateSubject(editingSubjId, { name: clean, color: editSubjColor })
      setEditingSubjId(null)
      addToast({
        title: 'Subject updated',
        description: `Saved changes to ${clean}.`,
        variant: 'success',
        duration: 2600,
      })
    } catch {
      // Handled by StudyContext
    } finally {
      setSavingSubj(false)
    }
  }

  const handleDeleteSubject = async (subj) => {
    try {
      const ok = await deleteSubject(subj.id)
      if (ok) {
        if (editingSubjId === subj.id) setEditingSubjId(null)
        addToast({
          title: 'Subject removed',
          description: `${subj.name} was deleted from your active subjects.`,
          variant: 'info',
          duration: 2600,
        })
      }
    } catch {
      // Handled by StudyContext
    }
  }

  // ─── Handlers: Tab 3 (Sound & Alerts) ────────────────────────
  const handleDesktopNotifyToggle = async (nextChecked) => {
    if (!nextChecked) {
      setDesktopNotify(false)
      return
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported')
      addToast({
        title: 'Desktop notifications unavailable',
        description: 'This browser does not support desktop notifications.',
        variant: 'warning',
      })
      return
    }
    if (Notification.permission === 'granted') {
      setNotifPermission('granted')
      setDesktopNotify(true)
      return
    }
    if (Notification.permission === 'denied') {
      setNotifPermission('denied')
      addToast({
        title: 'Notifications blocked by browser',
        description: 'Allow notifications for this site in your browser settings to enable alerts.',
        variant: 'warning',
      })
      return
    }
    try {
      const result = await Notification.requestPermission()
      setNotifPermission(result)
      if (result === 'granted') {
        setDesktopNotify(true)
        addToast({
          title: 'Desktop notifications enabled',
          description: 'Remember to save your alert preferences below.',
          variant: 'success',
        })
      } else {
        setDesktopNotify(false)
        addToast({
          title: 'Permission not granted',
          description: 'Desktop notifications remain off.',
          variant: 'info',
        })
      }
    } catch {
      setDesktopNotify(false)
    }
  }

  const handleSaveAlertSettings = async (e) => {
    e.preventDefault()
    setSavingAlerts(true)
    try {
      await updateSettings({
        soundAlerts,
        soundChoice,
        desktopNotify,
      })
      addToast({
        title: 'Sound & alert preferences saved',
        description: 'Your notification preferences are now active.',
        variant: 'success',
        duration: 2800,
      })
    } finally {
      setSavingAlerts(false)
    }
  }

  // ─── Handlers: Tab 4 (Profile & Privacy) ─────────────────────
  const handleCopyFriendCode = async () => {
    if (!user?.friendCode) return
    try {
      await navigator.clipboard.writeText(user.friendCode)
      setCopiedCode(true)
      addToast({
        title: 'Friend code copied',
        description: `${user.friendCode} copied to clipboard.`,
        variant: 'success',
        duration: 2500,
      })
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      addToast({
        title: 'Friend code',
        description: `Share ${user.friendCode} with friends.`,
        variant: 'info',
      })
    }
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    setProfileError('')
    const cleanName = profileName.trim()
    const cleanUsername = profileUsername.trim().toLowerCase()

    if (cleanName.length < 1) {
      setProfileError('Full name cannot be empty.')
      return
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      setProfileError(
        'Username must be 3–24 characters using lowercase letters, numbers, and underscores.'
      )
      return
    }

    setSavingProfile(true)
    try {
      await updateProfile({
        name: cleanName,
        username: cleanUsername,
        fieldOfStudy: profileField.trim(),
        institution: profileInstitution.trim(),
      })
      addToast({
        title: 'Profile updated',
        description: 'Your account profile details have been saved.',
        variant: 'success',
        duration: 3000,
      })
    } catch (err) {
      setProfileError(err?.message || 'Could not update profile right now.')
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSavePrivacy = async (e) => {
    e.preventDefault()
    setSavingPrivacy(true)
    try {
      await updatePrivacy({
        visibility,
        ...privacyFlags,
      })
      addToast({
        title: 'Privacy settings saved',
        description: 'Server-enforced profile visibility and field rules are updated.',
        variant: 'success',
        duration: 3000,
      })
    } catch (err) {
      addToast({
        title: 'Could not save privacy settings',
        description: err?.message || 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSavingPrivacy(false)
    }
  }

  const handleResetLocalData = () => {
    try {
      Object.values(LOCAL_STUDY_KEYS).forEach((key) => {
        window.localStorage.removeItem(key)
      })
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent('focusclock:logout', {}))
    setConfirmReset(false)
    addToast({
      title: 'Local data reset',
      description: 'Personal Mode subjects, sessions, tasks, and preferences restored to defaults.',
      variant: 'info',
    })
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        eyebrow="PREFERENCES"
        title="Settings"
        subtitle="Configure timer intervals, subjects, sound alerts, and privacy controls."
        badge={
          <span className={mode === 'group' ? 'badge-blue font-mono text-[11px]' : 'badge-slate font-mono text-[11px]'}>
            {mode === 'group' ? 'GROUP MODE · SYNCED' : 'PERSONAL MODE · LOCAL'}
          </span>
        }
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Settings sections"
        className="flex border-b border-slate-200/80 gap-5 overflow-x-auto"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <t.icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* ─── Tab 1: Timer & Goals ─────────────────────────────────── */}
      {activeTab === 'timer' && (
        <form onSubmit={handleSaveTimerSettings} className="space-y-6">
          <SectionCard
            title="Pomodoro & Daily Goal"
            subtitle="Customize interval durations, cycle length, and your daily study target"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="set-pomodoro" className="form-label">
                  Pomodoro (minutes)
                </label>
                <input
                  id="set-pomodoro"
                  type="number"
                  min="1"
                  max="180"
                  value={pomodoroMinutes}
                  onChange={(e) => setPomodoroMinutes(e.target.value)}
                  className="form-input font-mono tabular-nums"
                />
                <p className="text-[11px] text-slate-400 mt-1">Default: 25 min</p>
              </div>

              <div>
                <label htmlFor="set-short-break" className="form-label">
                  Short Break (minutes)
                </label>
                <input
                  id="set-short-break"
                  type="number"
                  min="1"
                  max="60"
                  value={shortBreakMinutes}
                  onChange={(e) => setShortBreakMinutes(e.target.value)}
                  className="form-input font-mono tabular-nums"
                />
                <p className="text-[11px] text-slate-400 mt-1">Default: 5 min</p>
              </div>

              <div>
                <label htmlFor="set-long-break" className="form-label">
                  Long Break (minutes)
                </label>
                <input
                  id="set-long-break"
                  type="number"
                  min="1"
                  max="90"
                  value={longBreakMinutes}
                  onChange={(e) => setLongBreakMinutes(e.target.value)}
                  className="form-input font-mono tabular-nums"
                />
                <p className="text-[11px] text-slate-400 mt-1">Default: 15 min</p>
              </div>

              <div>
                <label htmlFor="set-long-interval" className="form-label">
                  Long Break Interval
                </label>
                <input
                  id="set-long-interval"
                  type="number"
                  min="1"
                  max="12"
                  value={longBreakInterval}
                  onChange={(e) => setLongBreakInterval(e.target.value)}
                  className="form-input font-mono tabular-nums"
                />
                <p className="text-[11px] text-slate-400 mt-1">Focus blocks before long break</p>
              </div>

              <div>
                <label htmlFor="set-daily-goal" className="form-label">
                  Daily Goal (hours)
                </label>
                <input
                  id="set-daily-goal"
                  type="number"
                  min="0.5"
                  max="24"
                  step="0.5"
                  value={dailyGoalHours}
                  onChange={(e) => setDailyGoalHours(e.target.value)}
                  className="form-input font-mono tabular-nums"
                />
                <p className="text-[11px] text-slate-400 mt-1">Used for Dashboard &amp; Analytics targets</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Automation & Clock Format"
            subtitle="Control automatic phase transitions and time formatting across the workspace"
          >
            <div className="space-y-4 divide-y divide-slate-100">
              <ToggleSwitch
                id="toggle-auto-breaks"
                checked={autoStartBreaks}
                onChange={setAutoStartBreaks}
                label="Auto-start Breaks"
                description="Begin the break countdown automatically once a focus block finishes."
              />
              <div className="pt-4">
                <ToggleSwitch
                  id="toggle-auto-pomodoros"
                  checked={autoStartPomodoros}
                  onChange={setAutoStartPomodoros}
                  label="Auto-start Pomodoros"
                  description="Start the next focus interval immediately after a break completes."
                />
              </div>
              <div className="pt-4">
                <ToggleSwitch
                  id="toggle-24h-clock"
                  checked={use24Hour}
                  onChange={setUse24Hour}
                  label="24-Hour Clock Format"
                  description="Display 24-hour horological time on Digital Clock, World Clocks, and session timestamps."
                />
              </div>
            </div>
          </SectionCard>

          <div className="flex justify-end">
            <button type="submit" disabled={savingTimer} className="btn-primary text-sm">
              <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{savingTimer ? 'Saving...' : 'Save Timer & Goal Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ─── Tab 2: Subjects Manager ──────────────────────────────── */}
      {activeTab === 'subjects' && (
        <div className="space-y-6">
          <SectionCard
            title="Add Subject"
            subtitle="Create color-coded subjects for Focus Hub, Planner tasks, and Analytics"
          >
            <form onSubmit={handleAddSubject} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                <div className="sm:col-span-6">
                  <label htmlFor="settings-new-subject" className="form-label">
                    Subject Name
                  </label>
                  <input
                    id="settings-new-subject"
                    type="text"
                    required
                    maxLength={40}
                    placeholder="e.g. Organic Chemistry"
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    className="form-input"
                  />
                </div>

                <div className="sm:col-span-4">
                  <span className="form-label">Color Swatch</span>
                  <div
                    className="flex flex-wrap items-center gap-2 py-1.5"
                    role="radiogroup"
                    aria-label="New subject color"
                  >
                    {SUBJECT_PALETTE.map((swatch) => {
                      const active = newSubjColor === swatch.hex
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={swatch.name}
                          onClick={() => setNewSubjColor(swatch.hex)}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                            active ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        >
                          {active && (
                            <Check className="w-3.5 h-3.5 text-white" strokeWidth={2.5} aria-hidden="true" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={addingSubj || !newSubjName.trim()}
                    className="btn-primary w-full py-2.5 text-xs"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                    <span>{addingSubj ? 'Adding...' : 'Add'}</span>
                  </button>
                </div>
              </div>
            </form>
          </SectionCard>

          <SectionCard
            title="Your Subjects"
            subtitle={`${subjects.length} active ${subjects.length === 1 ? 'subject' : 'subjects'} · Rename, recolor, or remove subjects (at least 1 required)`}
          >
            <div className="divide-y divide-slate-100">
              {subjects.map((subj) => {
                const isEditing = editingSubjId === subj.id
                return (
                  <div key={subj.id} className="py-3 first:pt-0 last:pb-0">
                    {isEditing ? (
                      <form
                        onSubmit={handleSaveSubjectEdit}
                        className="flex flex-col sm:flex-row sm:items-center gap-3"
                      >
                        <label htmlFor={`edit-subj-${subj.id}`} className="sr-only">
                          Edit subject name
                        </label>
                        <input
                          id={`edit-subj-${subj.id}`}
                          type="text"
                          required
                          maxLength={40}
                          value={editSubjName}
                          onChange={(e) => setEditSubjName(e.target.value)}
                          className="form-input py-1.5 text-sm flex-1"
                          autoFocus
                        />

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {SUBJECT_PALETTE.map((swatch) => {
                            const active = editSubjColor === swatch.hex
                            return (
                              <button
                                key={swatch.hex}
                                type="button"
                                onClick={() => setEditSubjColor(swatch.hex)}
                                aria-label={swatch.name}
                                aria-pressed={active}
                                className={`w-5 h-5 rounded-full flex items-center justify-center ${
                                  active ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                                }`}
                                style={{ backgroundColor: swatch.hex }}
                              >
                                {active && (
                                  <Check className="w-3 h-3 text-white" strokeWidth={2.5} aria-hidden="true" />
                                )}
                              </button>
                            )
                          })}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            disabled={savingSubj || !editSubjName.trim()}
                            className="btn-primary py-1.5 px-3 text-xs rounded-lg"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSubjId(null)}
                            className="btn-ghost py-1.5 px-2 text-xs rounded-lg"
                            aria-label="Cancel editing"
                          >
                            <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-3 h-3 rounded-full flex-shrink-0"
                            style={{ backgroundColor: subj.color }}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-semibold text-slate-900 truncate">
                            {subj.name}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditingSubject(subj)}
                            aria-label={`Rename or recolor ${subj.name}`}
                            className="p-2 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubject(subj)}
                            disabled={subjects.length <= 1}
                            aria-label={`Delete ${subj.name}`}
                            title={
                              subjects.length <= 1
                                ? 'Keep at least one subject'
                                : `Delete ${subj.name}`
                            }
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-35 disabled:pointer-events-none"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </SectionCard>
        </div>
      )}

      {/* ─── Tab 3: Sound & Alerts ────────────────────────────────── */}
      {activeTab === 'alerts' && (
        <form onSubmit={handleSaveAlertSettings} className="space-y-6">
          <SectionCard
            title="Completion Chimes"
            subtitle="Synthesized Web Audio chimes requiring no external downloads"
            action={
              <button
                type="button"
                onClick={() => playChime(soundChoice)}
                className="btn-secondary text-xs py-1.5 px-3 rounded-lg"
              >
                <Volume2 className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                <span>Preview Sound</span>
              </button>
            }
          >
            <div className="space-y-5">
              <ToggleSwitch
                id="toggle-sound-alerts"
                checked={soundAlerts}
                onChange={setSoundAlerts}
                label="Audio Chime on Completion"
                description="Play your selected chime whenever a Pomodoro or countdown timer finishes."
              />

              <div className="pt-4 border-t border-slate-100">
                <p className="form-label mb-2.5">Chime Tone</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Chime tone">
                  {CHIME_OPTIONS.map((opt) => {
                    const selected = soundChoice === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => {
                          setSoundChoice(opt.id)
                          playChime(opt.id)
                        }}
                        className={`text-left p-3.5 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-primary-50/70 border-primary-300 ring-1 ring-primary-200'
                            : 'bg-white border-slate-200/80 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="text-xs font-semibold text-slate-900">{opt.name}</span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-primary-600 flex-shrink-0" strokeWidth={2.5} aria-hidden="true" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {opt.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Desktop Notifications"
            subtitle="Receive system banners even when FocusClock is in a background tab"
          >
            <div className="space-y-3">
              <ToggleSwitch
                id="toggle-desktop-notify"
                checked={desktopNotify}
                onChange={handleDesktopNotifyToggle}
                label="Browser Desktop Notifications"
                description="Notify you when a focus block or break ends."
              />
              <p className="text-[11px] font-mono text-slate-500">
                Browser permission:{' '}
                <span className="font-semibold text-slate-700 uppercase">
                  {notifPermission}
                </span>
              </p>
            </div>
          </SectionCard>

          <div className="flex justify-end">
            <button type="submit" disabled={savingAlerts} className="btn-primary text-sm">
              <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{savingAlerts ? 'Saving...' : 'Save Sound & Alert Settings'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ─── Tab 4: Profile & Privacy ─────────────────────────────── */}
      {activeTab === 'profile' && !isAuthenticated && (
        <div className="space-y-6">
          <SectionCard
            title="Personal Mode (Local Storage)"
            subtitle="Your study workspace is stored privately in this browser"
          >
            <div className="space-y-5">
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center flex-shrink-0">
                  <HardDrive className="w-4 h-4 text-slate-700" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    Studying locally without an account
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    All subjects, sessions, planner tasks, and timer preferences stay on this
                    device. Create a Group Mode account anytime to automatically import your local
                    data to the cloud, receive a shareable Friend Code, join private Study Rooms,
                    and manage granular dashboard privacy controls.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link to="/register" className="btn-primary text-xs py-2.5 px-4">
                  <Cloud className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Create Group Account</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Link>
                <Link to="/login" className="btn-secondary text-xs py-2.5 px-4">
                  Sign In to Existing Account
                </Link>
              </div>
            </div>
          </SectionCard>

          {/* Danger Zone: Reset Local Data */}
          <section className="bg-white border border-rose-200/80 rounded-2xl p-5 sm:p-6 shadow-card">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center flex-shrink-0">
                <AlertTriangle className="w-4 h-4 text-rose-600" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Reset Local Data
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Permanently clear all locally stored sessions, custom subjects, planner tasks,
                  and timer settings on this browser. This action cannot be undone.
                </p>

                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Reset Local Data</span>
                  </button>
                ) : (
                  <div className="mt-4 p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-rose-900">
                      Confirm permanent reset of all local Personal Mode data?
                    </p>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="btn-secondary text-xs py-1.5 px-3 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleResetLocalData}
                        className="btn-danger text-xs py-1.5 px-3 rounded-lg"
                      >
                        Yes, Clear Everything
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === 'profile' && isAuthenticated && (
        <div className="space-y-6">
          {/* Account Profile Form */}
          <form onSubmit={handleSaveProfile}>
            <SectionCard
              title="Account Profile"
              subtitle="Update your display name, handle, field of study, and institution"
            >
              <div className="space-y-4">
                {profileError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-xs font-medium text-rose-800"
                  >
                    {profileError}
                  </div>
                )}

                {/* Friend Code Strip */}
                {user?.friendCode && (
                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                        Your Friend Code
                      </p>
                      <p className="font-mono text-base font-semibold tabular-nums text-slate-900 mt-0.5">
                        {user.friendCode}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyFriendCode}
                      className="btn-secondary text-xs py-1.5 px-3 rounded-lg"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Copy Code</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="prof-name" className="form-label">
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      maxLength={80}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="form-input"
                    />
                  </div>

                  <div>
                    <label htmlFor="prof-username" className="form-label">
                      Username
                    </label>
                    <div className="relative">
                      <AtSign
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <input
                        id="prof-username"
                        type="text"
                        required
                        maxLength={24}
                        value={profileUsername}
                        onChange={(e) =>
                          setProfileUsername(
                            e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
                          )
                        }
                        className="form-input pl-10 font-mono text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="prof-field" className="form-label">
                      Field of Study
                    </label>
                    <input
                      id="prof-field"
                      type="text"
                      list="fc-field-suggestions"
                      maxLength={100}
                      placeholder="e.g. Computer Science"
                      value={profileField}
                      onChange={(e) => setProfileField(e.target.value)}
                      className="form-input"
                    />
                    <datalist id="fc-field-suggestions">
                      {FIELD_SUGGESTIONS.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label htmlFor="prof-institution" className="form-label">
                      Institution
                    </label>
                    <input
                      id="prof-institution"
                      type="text"
                      maxLength={120}
                      placeholder="University or school"
                      value={profileInstitution}
                      onChange={(e) => setProfileInstitution(e.target.value)}
                      className="form-input"
                    />
                  </div>
                </div>

                {user?.email && (
                  <p className="text-xs text-slate-500">
                    Signed in as <span className="font-mono text-slate-700">{user.email}</span>
                  </p>
                )}

                <div className="flex justify-end pt-2 border-t border-slate-100">
                  <button type="submit" disabled={savingProfile} className="btn-primary text-xs py-2.5 px-4">
                    <Save className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                  </button>
                </div>
              </div>
            </SectionCard>
          </form>

          {/* Privacy Controls Form */}
          <form onSubmit={handleSavePrivacy} className="space-y-6">
            <SectionCard
              title="Profile Visibility"
              subtitle="Enforced server-side before any data is returned to friends or search"
            >
              <div
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
                role="radiogroup"
                aria-label="Profile visibility"
              >
                {VISIBILITY_OPTIONS.map((opt) => {
                  const selected = visibility === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setVisibility(opt.id)}
                      className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between ${
                        selected
                          ? 'bg-primary-50/70 border-primary-300 ring-1 ring-primary-200'
                          : 'bg-white border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <opt.icon
                            className={`w-4 h-4 ${
                              selected ? 'text-primary-600' : 'text-slate-500'
                            }`}
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {selected && (
                            <Check
                              className="w-4 h-4 text-primary-600"
                              strokeWidth={2.5}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{opt.title}</p>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                          {opt.description}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </SectionCard>

            <SectionCard
              title="Granular Dashboard Sharing"
              subtitle="Choose exactly which metrics appear on your shared Friend Dashboard"
            >
              {visibility === 'private' && (
                <div className="mb-4 p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 text-xs text-amber-900">
                  Your profile is set to <strong>Private</strong>. All shared dashboard stats are
                  currently hidden from friends until you switch to Friends Only or Public.
                </div>
              )}

              <div className="space-y-4 divide-y divide-slate-100">
                {PRIVACY_TOGGLES.map((item, idx) => (
                  <div key={item.key} className={idx > 0 ? 'pt-4' : ''}>
                    <ToggleSwitch
                      id={`privacy-${item.key}`}
                      checked={Boolean(privacyFlags[item.key])}
                      onChange={(val) =>
                        setPrivacyFlags((prev) => ({ ...prev, [item.key]: val }))
                      }
                      label={item.label}
                      description={item.description}
                      disabled={visibility === 'private'}
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-5 mt-5 border-t border-slate-100">
                <button type="submit" disabled={savingPrivacy} className="btn-primary text-xs py-2.5 px-4">
                  <Shield className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{savingPrivacy ? 'Saving...' : 'Save Privacy Controls'}</span>
                </button>
              </div>
            </SectionCard>
          </form>
        </div>
      )}
    </div>
  )
}
