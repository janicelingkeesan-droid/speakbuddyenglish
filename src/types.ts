export type UserRole = 'student' | 'teacher';

export type AppView =
  | 'login'
  | 'home'
  | 'speaking'
  | 'friends'
  | 'me'
  | 'practice'
  | 'buddy'
  | 'group'
  | 'performance'
  | 'teacher';

export type AvatarId =
  | 'navy-owl'
  | 'mint-wave'
  | 'sky-spark'
  | 'amber-sun'
  | 'indigo-book'
  | 'emerald-leaf';

export type AvailabilityStatus = 'online' | 'practicing' | 'away';

export type TopicCategory =
  | 'Education'
  | 'Technology'
  | 'Environment'
  | 'Society'
  | 'Daily Life'
  | 'Current Issues';

export type DifficultyLevel = 'Beginner' | 'Intermediate' | 'Advanced';

export type BuddyScenario =
  | 'Everyday Campus Life'
  | 'MUET-Style Discussion'
  | 'Casual Small Talk';

export interface UserSession {
  id: string;
  uid?: string;
  name: string;
  email: string;
  avatarId?: AvatarId;
  availability?: AvailabilityStatus;
  role: UserRole;
  isDemo: boolean;
  authProvider?: 'firebase' | 'demo' | 'guest';
}

export interface StudentPublicProfile {
  uid: string;
  studentId: string;
  displayName: string;
  avatarId: AvatarId;
  availability: AvailabilityStatus;
  role: UserRole;
  createdAtISO?: string;
  updatedAtISO?: string;
}

export interface StudentPrivateStats {
  totalIndividualAttempts: number;
  totalGroupSessions: number;
  averageScore: number;
  currentStreak: number;
  longestStreak: number;
  proficiencyLevel: string;
  lastPracticeDateKuching: string | null;
}

export interface StudentPrivateProfile {
  uid: string;
  studentId: string;
  email: string;
  role: UserRole;
  stats: StudentPrivateStats;
  createdAtISO?: string;
  updatedAtISO?: string;
}

export type FriendRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  fromStudentId: string;
  fromName: string;
  fromAvatarId: AvatarId;
  toUid: string;
  toStudentId: string;
  toName: string;
  toAvatarId: AvatarId;
  status: FriendRequestStatus;
  createdAtISO: string;
  updatedAtISO: string;
}

export interface FriendshipParticipantInfo {
  uid: string;
  studentId: string;
  displayName: string;
  avatarId: AvatarId;
  availability?: AvailabilityStatus;
}

export interface FriendshipRecord {
  id: string;
  users: string[];
  participantProfiles: Record<string, FriendshipParticipantInfo>;
  createdAtISO: string;
}

export interface BlockRecord {
  id: string;
  blockerUid: string;
  blockedUid: string;
  blockedStudentId: string;
  blockedName: string;
  createdAtISO: string;
}

export interface ReportRecord {
  id: string;
  reporterUid: string;
  reportedUid: string;
  reportedStudentId: string;
  reason: string;
  details: string;
  status: 'submitted';
  createdAtISO: string;
}

export interface RoomInvitationRecord {
  id: string;
  roomId: string;
  roomCode: string;
  fromUid: string;
  fromStudentId: string;
  fromName: string;
  toUid: string;
  toStudentId: string;
  topic: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  createdAtISO: string;
  updatedAtISO: string;
}

export interface EncouragementMessageRecord {
  id: string;
  fromUid: string;
  fromStudentId: string;
  fromName: string;
  fromAvatarId: AvatarId;
  toUid: string;
  toStudentId: string;
  type: 'encouragement' | 'practice_invite' | 'reaction';
  emoji: string;
  text: string;
  read: boolean;
  createdAtISO: string;
}

export interface PracticeTopic {
  id: string;
  title: string;
  category: TopicCategory;
  difficulty: DifficultyLevel;
  prompt: string;
  guidingPoints: string[];
  recommendedSeconds: number;
}

export interface PracticeAttempt {
  id: string;
  attemptNumber: number;
  studentId: string;
  dateISO: string;
  topic: string;
  category: TopicCategory;
  difficulty: DifficultyLevel;
  durationSeconds: number;
  overallScore: number;
  fluencyScore: number;
  pronunciationScore: number;
  grammarScore: number;
  vocabularyScore: number;
  proficiencyLevel: string;
  transcript: string;
  summary: string;
  strengths: string[];
  areasForImprovement: string[];
  actionableTips: string[];
  isDemo?: boolean;
  source?: 'gemini' | 'fallback' | 'demo';
}

export interface VocabularyWord {
  id: string;
  word: string;
  pronunciation: string;
  definition: string;
  example: string;
  category: string;
  addedAtISO: string;
  isDemo?: boolean;
}

export interface SmartFeedback {
  hasCorrection: boolean;
  praise: string;
  originalPhrase?: string | null;
  improvedPhrase?: string | null;
  grammarNote?: string | null;
  vocabularyUpgrade?: {
    word: string;
    pronunciation: string;
    meaning: string;
    example: string;
  } | null;
}

export interface BuddyMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestampISO: string;
  smartFeedback?: SmartFeedback;
  source?: 'gemini' | 'fallback';
}

export interface LeaderboardEntry {
  anonymousId: string;
  isCurrentUser?: boolean;
  weeklyScore: number;
  monthlyScore: number;
  allTimeScore: number;
  weeklyAttempts: number;
  monthlyAttempts: number;
  allTimeAttempts: number;
  streakDays: number;
  proficiencyLevel: string;
}

export interface StudentRecord {
  studentId: string;
  displayName?: string;
  cohort: string;
  status: 'Active' | 'Inactive';
  totalAttempts: number;
  averageScore: number;
  fluencyAvg: number;
  pronunciationAvg: number;
  grammarAvg: number;
  vocabularyAvg: number;
  proficiencyLevel: string;
  streakDays: number;
  lastActiveISO: string;
  recentTopics: Array<{
    id?: string;
    dateISO: string;
    topic: string;
    category: TopicCategory;
    difficulty: DifficultyLevel;
    score: number;
    fluencyScore?: number;
    pronunciationScore?: number;
    grammarScore?: number;
    vocabularyScore?: number;
    durationSeconds?: number;
    summary: string;
  }>;
}

export interface StudyBuddy {
  id: string;
  name: string;
  email?: string;
  status: 'online' | 'ready' | 'offline';
  proficiencyLevel?: string;
  specialty?: string;
  addedAtISO: string;
}

export interface GroupTurnMessage {
  id: string;
  speakerId: string;
  speakerName: string;
  speakerRole: 'you' | 'teammate' | 'moderator';
  text: string;
  timestampISO: string;
  source?: 'gemini' | 'fallback';
}

export interface GroupAssessment {
  contributionScore: number;
  collaborativeScore: number;
  overallGroupScore: number;
  proficiencyLevel: string;
  summary: string;
  groupHighlights: string[];
  actionableTips: string[];
  source?: 'gemini' | 'fallback';
}

export interface GroupSessionRecord {
  id: string;
  roomId?: string;
  roomCode?: string;
  topic: string;
  category: TopicCategory;
  createdAtISO: string;
  completedAtISO: string;
  participants: Array<{ id: string; name: string }>;
  turns: GroupTurnMessage[];
  assessment: GroupAssessment;
}

export type GroupRoomPhase =
  | 'waiting'
  | 'preparation'
  | 'discussion'
  | 'completed'
  | 'cancelled';

export interface GroupRoomParticipant {
  uid: string;
  studentId: string;
  displayName: string;
  avatarId: AvatarId;
  joinedAtISO: string;
}

export interface GroupRoomRecord {
  id: string;
  roomCode: string;
  hostUid: string;
  hostStudentId: string;
  hostName: string;
  participantUids: string[];
  participants: GroupRoomParticipant[];
  participantCount: number;
  minParticipants: number;
  maxParticipants: number;
  topicId: string;
  topic: string;
  category: TopicCategory;
  prompt: string;
  guidingPoints: string[];
  status: 'waiting' | 'active' | 'completed' | 'cancelled';
  sessionStatus: GroupRoomPhase;
  prepDurationSeconds: number;
  minDiscussionSeconds: number;
  maxDiscussionSeconds: number;
  preparationStartedAtMs: number | null;
  preparationEndsAtMs: number | null;
  discussionStartedAtMs: number | null;
  minimumDiscussionEndsAtMs: number | null;
  maximumDiscussionEndsAtMs: number | null;
  completedAtMs: number | null;
  createdAtISO: string;
  updatedAtISO: string;
}

export interface GroupRoomResponseRecord {
  id: string;
  roomId: string;
  uid: string;
  studentId: string;
  displayName: string;
  avatarId: AvatarId;
  turnNumber: number;
  transcript: string;
  durationSeconds: number;
  hasAudioEvidence: boolean;
  submittedAtISO: string;
}

export interface GroupSessionParticipantResult {
  uid: string;
  studentId: string;
  displayName: string;
  assessed: boolean;
  evidenceStatus: 'assessed' | 'no_submission';
  evidenceType: 'audio_and_transcript' | 'transcript_only' | 'none';
  turnCount: number;
  totalDurationSeconds: number;
  contributionScore: number | null;
  collaborativeScore: number | null;
  overallGroupScore: number | null;
  proficiencyLevel: string | null;
  summary: string;
  groupHighlights: string[];
  actionableTips: string[];
  source?: 'gemini' | 'fallback';
}

export interface FirestoreGroupSessionRecord {
  id: string;
  roomId: string;
  roomCode: string;
  hostUid: string;
  participantUids: string[];
  participantResults: GroupSessionParticipantResult[];
  topic: string;
  category: TopicCategory;
  overallGroupScore: number | null;
  preparationSeconds: number;
  discussionSeconds: number;
  assessmentSummary: string;
  completedAtISO: string;
}

export interface GroupAttemptRecord {
  id: string;
  uid: string;
  studentId: string;
  sessionId: string;
  roomId: string;
  participantUids: string[];
  topic: string;
  category: TopicCategory;
  durationSeconds: number;
  contributionScore: number;
  collaborativeScore: number;
  overallGroupScore: number;
  proficiencyLevel: string;
  transcript: string;
  summary: string;
  groupHighlights: string[];
  actionableTips: string[];
  evidenceType: 'audio_and_transcript' | 'transcript_only';
  source: 'gemini' | 'fallback';
  dateISO: string;
}

export interface DailyActivityRecord {
  id: string;
  uid: string;
  studentId: string;
  dateKey: string;
  timezone: 'Asia/Kuching';
  individualCount: number;
  groupCount: number;
  createdAtISO?: string;
  updatedAtISO?: string;
}

export type AchievementTier =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond';

export type AchievementCategory =
  | 'practice'
  | 'group'
  | 'streak'
  | 'performance';

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  requirementText: string;
  category: AchievementCategory;
  tier: AchievementTier;
  target: number;
  unitSingular: string;
  unitPlural: string;
  sortOrder: number;
}

export interface AchievementRecord {
  achievementId: string;
  uid: string;
  unlocked: boolean;
  unlockedAt: string | null;
  progress: number;
  target: number;
  celebrated: boolean;
  lastUpdatedAtISO?: string;
}

export interface ComputedAchievement extends AchievementDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
  progress: number;
  completionPercent: number;
  remaining: number;
  remainingLabel: string;
  celebrated: boolean;
}

export interface AchievementJourneyMilestone {
  tier: AchievementTier;
  levelTitle: string;
  subtitle: string;
  requiredTotalBadges: number;
  requireTierBadge: boolean;
  unlockedInTier: number;
  totalInTier: number;
  status: 'completed' | 'current' | 'upcoming' | 'locked';
}

export interface AchievementSummary {
  achievements: ComputedAchievement[];
  unlockedCount: number;
  totalCount: number;
  completionPercentage: number;
  currentTier: AchievementTier;
  currentLevelTitle: string;
  currentLevelSubtitle: string;
  nextBadgeToUnlock: ComputedAchievement | null;
  journeyMilestones: AchievementJourneyMilestone[];
  recentUnlockedBadges: ComputedAchievement[];
  newlyUnlockedQueue: ComputedAchievement[];
  isDemo: boolean;
}

