import React, { useEffect, useMemo, useState } from 'react';
import {
  Home,
  Mic,
  UsersRound,
  User,
  Users,
  Menu,
  X,
  LogOut,
  RotateCcw,
  GraduationCap,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { DEMO_LEADERBOARD_PEERS } from './data/demoData';
import {
  AchievementRecord,
  AppView,
  BlockRecord,
  ComputedAchievement,
  DailyActivityRecord,
  EncouragementMessageRecord,
  FirestoreGroupSessionRecord,
  FriendRequestRecord,
  FriendshipRecord,
  GroupAttemptRecord,
  GroupRoomRecord,
  GroupSessionRecord,
  PracticeAttempt,
  RoomInvitationRecord,
  StudentPrivateStats,
  StudentRecord,
  StudyBuddy,
  UserRole,
  VocabularyWord,
} from './types';
import { computeAchievementSummary } from './data/achievementsCatalog';
import {
  clearDemoAchievementStorage,
  loadDemoAchievementsMap,
  loadSeenUnlockIds,
  markAchievementCelebratedInFirestore,
  persistSeenUnlockId,
  saveDemoAchievementsFromSummary,
  subscribeToUserAchievements,
  syncUserAchievements,
} from './services/achievementService';
import {
  buildActivityDayMap,
  computeRealStreaks,
  computeStreaksFromDateKeys,
  computeStudentStats,
  loadAttempts,
  loadGroupSessions,
  loadLeaderboardOptIn,
  loadStudyBuddies,
  loadTeacherStudents,
  loadVocabulary,
  mapOverallScoreToProficiency,
  resetDemoData,
  saveAttempts,
  saveGroupSessions,
  saveLeaderboardOptIn,
  saveStudyBuddies,
  saveTeacherStudents,
  saveVocabulary,
} from './utils/storage';
import {
  deleteUserVocabularyWord,
  loadUserIndividualAttempts,
  loadUserVocabulary,
  saveUserIndividualAttempt,
  saveUserVocabularyWord,
  subscribeToDailyActivity,
} from './services/profileService';
import { subscribeToSocialState } from './services/friendsService';
import {
  acceptRoomInvitationAndJoin,
  subscribeToGroupUserWorkspace,
} from './services/groupRoomService';
import { useAuth } from './contexts/AuthContext';
import { SpeakBuddyLogo } from './components/SpeakBuddyLogo';
import { AttemptDetailModal } from './components/AttemptDetailModal';
import { AchievementUnlockPopup } from './components/AchievementUnlockPopup';
import { LoginView } from './views/LoginView';
import { HomeView } from './views/HomeView';
import { SpeakingHubView } from './views/SpeakingHubView';
import { FriendsView } from './views/FriendsView';
import { MeView } from './views/MeView';
import { SpeakingStudioView } from './views/SpeakingStudioView';
import { SpeakingBuddyView } from './views/SpeakingBuddyView';
import { GroupSpeakingView } from './views/GroupSpeakingView';
import { PerformanceHistoryView } from './views/PerformanceHistoryView';
import { TeacherDashboardView } from './views/TeacherDashboardView';

export default function App() {
  const {
    session,
    publicProfile,
    privateProfile,
    profileSyncWarning,
    updateMyProfile,
    authReady,
    logout,
    switchDemoRole,
  } = useAuth();
  const [activeView, setActiveView] = useState<AppView>('login');

  const [attempts, setAttempts] = useState<PracticeAttempt[]>([]);
  const [vocabulary, setVocabulary] = useState<VocabularyWord[]>([]);
  const [leaderboardOptIn, setLeaderboardOptIn] = useState<boolean>(false);
  const [buddies, setBuddies] = useState<StudyBuddy[]>([]);
  const [groupSessions, setGroupSessions] = useState<GroupSessionRecord[]>([]);
  const [teacherStudents, setTeacherStudents] = useState<StudentRecord[]>([]);
  const [lastActiveStudentId, setLastActiveStudentId] = useState<string>('SB-2048');

  // Stage 4 Live Firestore Social State (isolated strictly to Firebase users)
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestRecord[]>([]);
  const [blocks, setBlocks] = useState<BlockRecord[]>([]);
  const [incomingEncouragements, setIncomingEncouragements] = useState<
    EncouragementMessageRecord[]
  >([]);
  const [sentEncouragements, setSentEncouragements] = useState<
    EncouragementMessageRecord[]
  >([]);
  const [roomInvitations, setRoomInvitations] = useState<RoomInvitationRecord[]>([]);
  const [socialSyncError, setSocialSyncError] = useState<string | null>(null);

  // Stage 5-8 Live Firestore Daily Activity & Group Speaking Rooms State
  const [dailyActivity, setDailyActivity] = useState<DailyActivityRecord[]>([]);
  const [rooms, setRooms] = useState<GroupRoomRecord[]>([]);
  const [firestoreGroupSessions, setFirestoreGroupSessions] = useState<
    FirestoreGroupSessionRecord[]
  >([]);
  const [groupAttempts, setGroupAttempts] = useState<GroupAttemptRecord[]>([]);
  const [outgoingRoomInvites, setOutgoingRoomInvites] = useState<
    RoomInvitationRecord[]
  >([]);
  const [pendingRoomIdToOpen, setPendingRoomIdToOpen] = useState<string | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(false);
  const [workspaceSyncError, setWorkspaceSyncError] = useState<string | null>(null);
  const [syncNonce, setSyncNonce] = useState<number>(0);

  // Gamified Achievements State (isolated per Firebase UID or Demo Mode)
  const [achievementRecords, setAchievementRecords] = useState<
    Record<string, AchievementRecord>
  >({});
  const [achievementsReady, setAchievementsReady] = useState<boolean>(false);
  const [seenUnlockIds, setSeenUnlockIds] = useState<Set<string>>(new Set());

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inspectedAttempt, setInspectedAttempt] = useState<PracticeAttempt | null>(null);

  const studentStats = useMemo(() => computeStudentStats(attempts), [attempts]);

  const activityDayMap = useMemo(
    () =>
      buildActivityDayMap({
        dailyActivities: session?.isDemo ? undefined : dailyActivity,
        attempts,
        groupAttemptDates: session?.isDemo
          ? groupSessions.map((g) => g.completedAtISO)
          : groupAttempts.map((g) => g.dateISO),
      }),
    [attempts, dailyActivity, groupAttempts, groupSessions, session?.isDemo]
  );

  const activityStats = useMemo(
    () => computeStreaksFromDateKeys(Object.keys(activityDayMap)),
    [activityDayMap]
  );

  const scoreSummary = useMemo(() => {
    if (session?.isDemo) {
      const scored = attempts.map((a) => a.overallScore);
      return {
        averageScore: studentStats.averageScore,
        latestScore: scored.length > 0 ? studentStats.latestScore : null,
        bestScore: scored.length > 0 ? studentStats.personalBest : null,
        proficiencyLevel:
          scored.length > 0
            ? studentStats.currentLevel
            : 'Not enough assessment data yet.',
      };
    }

    const combined: Array<{
      score: number;
      dateISO: string;
      proficiencyLevel: string;
    }> = [
      ...attempts.map((a) => ({
        score: a.overallScore,
        dateISO: a.dateISO,
        proficiencyLevel: a.proficiencyLevel,
      })),
      ...groupAttempts.map((g) => ({
        score: g.overallGroupScore,
        dateISO: g.dateISO,
        proficiencyLevel: g.proficiencyLevel,
      })),
    ].sort((a, b) => Date.parse(b.dateISO) - Date.parse(a.dateISO));

    if (combined.length === 0) {
      return {
        averageScore: 0,
        latestScore: null as number | null,
        bestScore: null as number | null,
        proficiencyLevel: 'Not enough assessment data yet.',
      };
    }

    const averageScore = Math.round(
      combined.reduce((acc, item) => acc + item.score, 0) / combined.length
    );
    const latestScore = combined[0].score;
    const bestScore = Math.max(...combined.map((c) => c.score));
    const proficiencyLevel =
      combined[0].proficiencyLevel || mapOverallScoreToProficiency(averageScore);

    return {
      averageScore,
      latestScore,
      bestScore,
      proficiencyLevel,
    };
  }, [attempts, groupAttempts, session?.isDemo, studentStats]);

  const homeStats: StudentPrivateStats = useMemo(() => {
    const activeDayCount = Object.keys(activityDayMap).length;
    return {
      totalIndividualAttempts: attempts.length,
      totalGroupSessions: session?.isDemo
        ? groupSessions.length
        : groupAttempts.length,
      averageScore: scoreSummary.averageScore,
      currentStreak: session?.isDemo
        ? studentStats.streakDays
        : activeDayCount > 0
          ? activityStats.currentStreak
          : 0,
      longestStreak: session?.isDemo
        ? studentStats.longestStreak
        : activeDayCount > 0
          ? Math.max(
              activityStats.longestStreak,
              privateProfile?.stats.longestStreak ?? 0
            )
          : 0,
      proficiencyLevel: scoreSummary.proficiencyLevel,
      lastPracticeDateKuching: activityStats.lastPracticeDateKuching,
    };
  }, [
    activityDayMap,
    activityStats.currentStreak,
    activityStats.lastPracticeDateKuching,
    activityStats.longestStreak,
    attempts.length,
    groupAttempts.length,
    groupSessions.length,
    privateProfile?.stats.longestStreak,
    scoreSummary.averageScore,
    scoreSummary.proficiencyLevel,
    session?.isDemo,
    studentStats.longestStreak,
    studentStats.streakDays,
  ]);

  const achievementSummary = useMemo(
    () =>
      computeAchievementSummary({
        attempts,
        groupAttempts,
        groupSessions,
        currentStreak: homeStats.currentStreak,
        longestStreak: homeStats.longestStreak,
        totalActiveDays: activityStats.totalActiveDays,
        persistedRecords: achievementRecords,
        seenPopupIds: seenUnlockIds,
        isDemo: Boolean(session?.isDemo),
      }),
    [
      achievementRecords,
      activityStats.totalActiveDays,
      attempts,
      groupAttempts,
      groupSessions,
      homeStats.currentStreak,
      homeStats.longestStreak,
      seenUnlockIds,
      session?.isDemo,
    ]
  );

  useEffect(() => {
    if (session?.role === 'student' && session.id) {
      setLastActiveStudentId(session.id);
    }
  }, [session]);

  useEffect(() => {
    if (!authReady) return;
    let active = true;

    const resetAllWorkspaceState = () => {
      setAttempts([]);
      setVocabulary([]);
      setBuddies([]);
      setGroupSessions([]);
      setTeacherStudents([]);
      setLeaderboardOptIn(false);
      setInspectedAttempt(null);
      setFriendships([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setBlocks([]);
      setIncomingEncouragements([]);
      setSentEncouragements([]);
      setRoomInvitations([]);
      setSocialSyncError(null);
      setDailyActivity([]);
      setRooms([]);
      setFirestoreGroupSessions([]);
      setGroupAttempts([]);
      setOutgoingRoomInvites([]);
      setPendingRoomIdToOpen(null);
      setWorkspaceLoading(false);
      setWorkspaceSyncError(null);
      setAchievementRecords({});
      setAchievementsReady(false);
      setSeenUnlockIds(new Set());
    };

    if (!session) {
      resetAllWorkspaceState();
      return;
    }

    if (session.isDemo) {
      const demoAttempts = loadAttempts();
      const demoGroup = loadGroupSessions();
      const demoStats = computeStudentStats(demoAttempts);
      const demoDayMap = buildActivityDayMap({
        attempts: demoAttempts,
        groupAttemptDates: demoGroup.map((g) => g.completedAtISO),
      });
      const demoActivityStats = computeStreaksFromDateKeys(
        Object.keys(demoDayMap)
      );
      let demoMap = loadDemoAchievementsMap();
      if (Object.keys(demoMap).length === 0) {
        const baselineSummary = computeAchievementSummary({
          attempts: demoAttempts,
          groupAttempts: [],
          groupSessions: demoGroup,
          currentStreak: demoStats.streakDays,
          longestStreak: demoStats.longestStreak,
          totalActiveDays: demoActivityStats.totalActiveDays,
          isDemo: true,
        });
        const seededSummary = {
          ...baselineSummary,
          achievements: baselineSummary.achievements.map((a) => ({
            ...a,
            celebrated: a.unlocked,
          })),
        };
        demoMap = saveDemoAchievementsFromSummary(seededSummary);
      }

      setAttempts(demoAttempts);
      setVocabulary(loadVocabulary());
      setBuddies(loadStudyBuddies());
      setGroupSessions(demoGroup);
      setTeacherStudents(loadTeacherStudents());
      setLeaderboardOptIn(loadLeaderboardOptIn());
      setFriendships([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setBlocks([]);
      setIncomingEncouragements([]);
      setSentEncouragements([]);
      setRoomInvitations([]);
      setSocialSyncError(null);
      setDailyActivity([]);
      setRooms([]);
      setFirestoreGroupSessions([]);
      setGroupAttempts([]);
      setOutgoingRoomInvites([]);
      setPendingRoomIdToOpen(null);
      setWorkspaceLoading(false);
      setWorkspaceSyncError(null);
      setAchievementRecords(demoMap);
      setSeenUnlockIds(loadSeenUnlockIds('demo'));
      setAchievementsReady(true);
      return;
    }

    // Strict isolation: clear any prior demo/user state immediately
    resetAllWorkspaceState();

    let unsubscribeSocial: (() => void) | undefined;
    let unsubscribeActivity: (() => void) | undefined;
    let unsubscribeGroupWorkspace: (() => void) | undefined;
    let unsubscribeAchievements: (() => void) | undefined;

    if (session.uid) {
      const uid = session.uid;
      setWorkspaceLoading(true);
      setSeenUnlockIds(loadSeenUnlockIds(uid));

      Promise.all([
        loadUserIndividualAttempts(uid).then((loadedAttempts) => {
          if (active) setAttempts(loadedAttempts);
        }),
        loadUserVocabulary(uid).then((loadedVocab) => {
          if (active) setVocabulary(loadedVocab);
        }),
      ])
        .catch(() => {
          if (active) {
            setWorkspaceSyncError(
              'Unable to load your saved practice records right now. Please try again.'
            );
          }
        })
        .finally(() => {
          if (active) setWorkspaceLoading(false);
        });

      unsubscribeSocial = subscribeToSocialState(uid, {
        onFriendships: (list) => active && setFriendships(list),
        onIncomingRequests: (list) => active && setIncomingRequests(list),
        onOutgoingRequests: (list) => active && setOutgoingRequests(list),
        onBlocks: (list) => active && setBlocks(list),
        onIncomingEncouragements: (list) =>
          active && setIncomingEncouragements(list),
        onSentEncouragements: (list) => active && setSentEncouragements(list),
        onRoomInvitations: (list) => active && setRoomInvitations(list),
        onError: (msg) => active && setSocialSyncError(msg),
      });

      unsubscribeActivity = subscribeToDailyActivity(uid, {
        onData: (records) => active && setDailyActivity(records),
        onError: (msg) =>
          active && setWorkspaceSyncError((prev) => prev || msg),
      });

      unsubscribeGroupWorkspace = subscribeToGroupUserWorkspace(uid, {
        onRooms: (list) => active && setRooms(list),
        onGroupSessions: (list) => active && setFirestoreGroupSessions(list),
        onGroupAttempts: (list) => active && setGroupAttempts(list),
        onOutgoingInvites: (list) => active && setOutgoingRoomInvites(list),
        onError: (msg) =>
          active && setWorkspaceSyncError((prev) => prev || msg),
      });

      unsubscribeAchievements = subscribeToUserAchievements(uid, {
        onData: (map) => {
          if (!active) return;
          setAchievementRecords(map);
          setAchievementsReady(true);
        },
        onError: (msg) =>
          active && setWorkspaceSyncError((prev) => prev || msg),
      });
    }

    return () => {
      active = false;
      unsubscribeSocial?.();
      unsubscribeActivity?.();
      unsubscribeGroupWorkspace?.();
      unsubscribeAchievements?.();
    };
  }, [authReady, session?.isDemo, session?.uid, session?.authProvider, syncNonce]);

  useEffect(() => {
    if (!authReady || !session || !achievementsReady) return;
    if (session.isDemo) {
      saveDemoAchievementsFromSummary(achievementSummary);
      return;
    }
    if (!session.uid || workspaceLoading) return;

    void syncUserAchievements(
      session.uid,
      achievementSummary.achievements,
      achievementRecords
    ).catch(() => {
      // Logged via handleFirestoreError
    });
  }, [
    achievementRecords,
    achievementSummary,
    achievementsReady,
    authReady,
    session,
    workspaceLoading,
  ]);

  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      setActiveView('login');
      return;
    }
    setActiveView((prev) => {
      if (prev === 'login') {
        return session.role === 'teacher' ? 'teacher' : 'home';
      }
      if (prev === 'teacher' && !session.isDemo && session.role !== 'teacher') {
        return 'home';
      }
      return prev;
    });
  }, [authReady, session]);

  const handleLogout = async () => {
    await logout();
    setActiveView('login');
    setMobileMenuOpen(false);
  };

  const handleSwitchRole = (targetRole: UserRole) => {
    if (!session || !session.isDemo) return;
    switchDemoRole(targetRole);
    setActiveView(targetRole === 'teacher' ? 'teacher' : 'home');
  };

  const handleAttemptSaved = (newAttempt: PracticeAttempt) => {
    const cleanAttempt: PracticeAttempt = {
      ...newAttempt,
      isDemo: Boolean(session?.isDemo),
    };
    const updated = [...attempts, cleanAttempt];
    setAttempts(updated);
    if (session?.isDemo) {
      saveAttempts(updated);
    } else if (session?.uid) {
      const combinedDates = [
        ...updated.map((a) => a.dateISO),
        ...groupAttempts.map((g) => g.dateISO),
      ];
      const nextStreaks = computeRealStreaks(combinedDates);
      const combinedScores = [
        ...updated.map((a) => a.overallScore),
        ...groupAttempts.map((g) => g.overallGroupScore),
      ];
      const avgCombined =
        combinedScores.length > 0
          ? Math.round(
              combinedScores.reduce((acc, s) => acc + s, 0) /
                combinedScores.length
            )
          : 0;
      void saveUserIndividualAttempt({
        uid: session.uid,
        studentId: session.id,
        attempt: cleanAttempt,
        updatedStats: {
          totalIndividualAttempts: updated.length,
          totalGroupSessions: groupAttempts.length,
          averageScore: avgCombined,
          currentStreak: nextStreaks.currentStreak,
          longestStreak: Math.max(
            nextStreaks.longestStreak,
            privateProfile?.stats.longestStreak ?? 0
          ),
          proficiencyLevel:
            cleanAttempt.proficiencyLevel ||
            mapOverallScoreToProficiency(avgCombined),
          lastPracticeDateKuching: nextStreaks.lastPracticeDateKuching,
        },
      }).catch(() => {
        // Firestore persistence error is logged by handleFirestoreError
      });
    }
    setInspectedAttempt(cleanAttempt);
  };

  const handleAddVocabularyWord = (
    wordInput: Omit<VocabularyWord, 'id' | 'addedAtISO'>
  ) => {
    const entry: VocabularyWord = {
      ...wordInput,
      id: `voc-${Date.now()}`,
      addedAtISO: new Date().toISOString(),
      isDemo: false,
    };
    const updated = [entry, ...vocabulary];
    setVocabulary(updated);
    if (session?.isDemo) {
      saveVocabulary(updated);
    } else if (session?.uid) {
      void saveUserVocabularyWord(session.uid, entry).catch(() => {
        // Logged via handleFirestoreError
      });
    }
  };

  const handleDeleteVocabularyWord = (id: string) => {
    const updated = vocabulary.filter((w) => w.id !== id);
    setVocabulary(updated);
    if (session?.isDemo) {
      saveVocabulary(updated);
    } else if (session?.uid) {
      void deleteUserVocabularyWord(session.uid, id).catch(() => {
        // Logged via handleFirestoreError
      });
    }
  };

  const handleToggleLeaderboardOptIn = (val: boolean) => {
    setLeaderboardOptIn(val);
    if (session?.isDemo) {
      saveLeaderboardOptIn(val);
    }
  };

  const handleUpdateBuddies = (updated: StudyBuddy[]) => {
    setBuddies(updated);
    if (session?.isDemo) {
      saveStudyBuddies(updated);
    }
  };

  const handleSaveGroupSession = (record: GroupSessionRecord) => {
    const updated = [record, ...groupSessions];
    setGroupSessions(updated);
    if (session?.isDemo) {
      saveGroupSessions(updated);
    }
  };

  const handleAddTeacherStudent = (student: StudentRecord) => {
    const updated = [student, ...teacherStudents];
    setTeacherStudents(updated);
    if (session?.isDemo) {
      saveTeacherStudents(updated);
    }
  };

  const handleToggleStudentStatus = (studentId: string) => {
    const updated = teacherStudents.map((stu) =>
      stu.studentId === studentId
        ? {
            ...stu,
            status: stu.status === 'Active' ? ('Inactive' as const) : ('Active' as const),
          }
        : stu
    );
    setTeacherStudents(updated);
    if (session?.isDemo) {
      saveTeacherStudents(updated);
    }
  };

  const handleResetDemo = () => {
    clearDemoAchievementStorage();
    const restored = resetDemoData();
    setAttempts(restored.attempts);
    setVocabulary(restored.vocabulary);
    setBuddies(restored.buddies);
    setGroupSessions(restored.groupSessions);
    setTeacherStudents(restored.teacherStudents);
    setLeaderboardOptIn(true);
    setInspectedAttempt(null);

    const demoStats = computeStudentStats(restored.attempts);
    const demoDayMap = buildActivityDayMap({
      attempts: restored.attempts,
      groupAttemptDates: restored.groupSessions.map((g) => g.completedAtISO),
    });
    const demoActStats = computeStreaksFromDateKeys(Object.keys(demoDayMap));
    const seeded = computeAchievementSummary({
      attempts: restored.attempts,
      groupAttempts: [],
      groupSessions: restored.groupSessions,
      currentStreak: demoStats.streakDays,
      longestStreak: demoStats.longestStreak,
      totalActiveDays: demoActStats.totalActiveDays,
      isDemo: true,
    });
    const savedDemoMap = saveDemoAchievementsFromSummary({
      ...seeded,
      achievements: seeded.achievements.map((a) => ({
        ...a,
        celebrated: a.unlocked,
      })),
    });
    setAchievementRecords(savedDemoMap);
    setSeenUnlockIds(new Set());
  };

  const handleAcknowledgeAchievement = (badge: ComputedAchievement) => {
    const scopeKey = session?.isDemo ? 'demo' : session?.uid || 'guest';
    const nextSeen = persistSeenUnlockId(scopeKey, badge.id);
    setSeenUnlockIds(nextSeen);

    if (session?.isDemo) {
      const updatedMap: Record<string, AchievementRecord> = {
        ...achievementRecords,
        [badge.id]: {
          achievementId: badge.id,
          uid: 'demo',
          unlocked: true,
          unlockedAt: badge.unlockedAt ?? new Date().toISOString(),
          progress: badge.target,
          target: badge.target,
          celebrated: true,
          lastUpdatedAtISO: new Date().toISOString(),
        },
      };
      setAchievementRecords(updatedMap);
      saveDemoAchievementsFromSummary({
        ...achievementSummary,
        achievements: achievementSummary.achievements.map((a) =>
          a.id === badge.id ? { ...a, celebrated: true } : a
        ),
      });
      return;
    }

    if (session?.uid) {
      const existing = achievementRecords[badge.id];
      setAchievementRecords((prev) => ({
        ...prev,
        [badge.id]: {
          achievementId: badge.id,
          uid: session.uid!,
          unlocked: true,
          unlockedAt:
            existing?.unlockedAt ??
            badge.unlockedAt ??
            new Date().toISOString(),
          progress: badge.target,
          target: badge.target,
          celebrated: true,
          lastUpdatedAtISO: new Date().toISOString(),
        },
      }));
      void markAchievementCelebratedInFirestore(
        session.uid,
        badge,
        existing
      ).catch(() => {
        // Logged via handleFirestoreError
      });
    }
  };

  const refreshUserWorkspace = async () => {
    if (!session?.uid || session.isDemo) return;
    setWorkspaceSyncError(null);
    const uid = session.uid;
    const [loadedAttempts, loadedVocab] = await Promise.all([
      loadUserIndividualAttempts(uid),
      loadUserVocabulary(uid),
    ]);
    setAttempts(loadedAttempts);
    setVocabulary(loadedVocab);
    setSyncNonce((n) => n + 1);
  };

  const handleAcceptRoomInvite = async (inv: RoomInvitationRecord) => {
    if (!publicProfile || session?.isDemo) return;
    const room = await acceptRoomInvitationAndJoin({
      invitation: inv,
      myProfile: publicProfile,
    });
    setPendingRoomIdToOpen(room.id);
    setActiveView('group');
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F8FD] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-[#1E3A8A]" />
          <span>Loading SpeakBuddy workspace...</span>
        </div>
      </div>
    );
  }

  if (!session || activeView === 'login') {
    return <LoginView />;
  }

  const primaryStudentNav: Array<{
    id: 'home' | 'speaking' | 'friends' | 'me';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'speaking', label: 'Speaking', icon: Mic },
    { id: 'friends', label: 'Friends', icon: UsersRound },
    { id: 'me', label: 'Me', icon: User },
  ];

  const isSectionActive = (sectionId: 'home' | 'speaking' | 'friends' | 'me') => {
    if (sectionId === 'speaking') {
      return (
        activeView === 'speaking' ||
        activeView === 'practice' ||
        activeView === 'buddy' ||
        activeView === 'group'
      );
    }
    if (sectionId === 'me') {
      return activeView === 'me' || activeView === 'performance';
    }
    return activeView === sectionId;
  };

  const viewTitles: Record<AppView, string> = {
    login: 'Sign In',
    home: 'Home',
    speaking: 'Speaking',
    friends: 'Friends',
    me: 'Me',
    practice: 'Individual Speaking',
    buddy: 'AI Speaking Buddy',
    group: 'Group Speaking',
    performance: 'Performance, History & Vocabulary',
    teacher: 'Teacher Dashboard',
  };

  const canAccessTeacherConsole = session.isDemo || session.role === 'teacher';

  const navigateTo = (view: AppView) => {
    if (view === 'teacher' && !canAccessTeacherConsole) {
      setActiveView('home');
      setMobileMenuOpen(false);
      return;
    }
    setActiveView(view);
    setMobileMenuOpen(false);
    if (session.isDemo) {
      if (view === 'teacher' && session.role !== 'teacher') {
        handleSwitchRole('teacher');
      } else if (view !== 'teacher' && session.role !== 'student') {
        handleSwitchRole('student');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F8FD] text-slate-900 flex">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Desktop Sidebar & Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          {/* Sidebar Header */}
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <SpeakBuddyLogo compact />
              <p className="text-[11px] font-medium text-slate-400 mt-1">
                Never speak alone.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 lg:hidden"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 4 Primary Student Sections */}
          <nav className="p-4 space-y-1" aria-label="Primary navigation">
            <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400">
              SpeakBuddy
            </div>
            {primaryStudentNav.map((item) => {
              const Icon = item.icon;
              const active = isSectionActive(item.id);
              const pendingFriendsCount =
                item.id === 'friends'
                  ? incomingRequests.filter((r) => r.status === 'pending').length +
                    roomInvitations.filter((i) => i.status === 'pending').length
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1E3A8A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#A7F3D0]' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {pendingFriendsCount > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                        active
                          ? 'bg-[#10B981] text-white'
                          : 'bg-[#ECFDF5] text-emerald-900'
                      }`}
                    >
                      {pendingFriendsCount}
                    </span>
                  )}
                </button>
              );
            })}

            {canAccessTeacherConsole && (
              <>
                <div className="pt-5 px-3 py-1.5 text-[11px] font-semibold text-slate-400">
                  {session.isDemo ? 'Demo Educator Console' : 'Educator Console'}
                </div>
                <button
                  type="button"
                  onClick={() => navigateTo('teacher')}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    activeView === 'teacher'
                      ? 'bg-[#1E3A8A] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Users
                    className={`w-4 h-4 shrink-0 ${
                      activeView === 'teacher' ? 'text-[#A7F3D0]' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">Teacher Dashboard</span>
                </button>
              </>
            )}
          </nav>
        </div>

        {/* Sidebar Footer: Account & Controls */}
        <div className="p-4 border-t border-slate-100 space-y-3">
          <div className="px-3 py-2.5 rounded-xl bg-[#F4F8FD] border border-blue-100">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {session.name}
            </div>
            <div className="text-[11px] text-slate-500 font-mono truncate">
              {session.id} · {session.isDemo ? 'Demo' : session.role === 'teacher' ? 'Teacher' : 'Student'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {session.isDemo && (
              <button
                type="button"
                onClick={handleResetDemo}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600 transition-colors whitespace-nowrap"
                title="Restore Demo Mode sample data"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Demo
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleLogout()}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-xs font-medium text-slate-600 transition-colors whitespace-nowrap ${
                session.isDemo ? '' : 'w-full'
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              {(activeView === 'practice' || activeView === 'buddy' || activeView === 'group') && (
                <button
                  type="button"
                  onClick={() => navigateTo('speaking')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline mr-1 shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Speaking
                </button>
              )}
              {activeView === 'performance' && (
                <button
                  type="button"
                  onClick={() => navigateTo('me')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline mr-1 shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Me
                </button>
              )}
              <span className="text-slate-400 hidden sm:inline">SpeakBuddy</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-semibold text-slate-900 truncate">
                {viewTitles[activeView]}
              </span>
            </div>
          </div>

          {/* Role Control (Demo Mode quick-switch separated from real Firebase accounts) */}
          <div className="flex items-center gap-3 shrink-0">
            {session.isDemo ? (
              <div
                className="flex items-center gap-1 p-1 rounded-xl bg-slate-100"
                role="group"
                aria-label="Demo mode role switch"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchRole('student')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    session.role === 'student'
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Demo Student</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRole('teacher')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    session.role === 'teacher'
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Demo Teacher</span>
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F8FD] border border-blue-100 text-xs font-mono font-semibold text-[#1E3A8A]">
                <GraduationCap className="w-3.5 h-3.5 text-[#10B981]" />
                <span>{session.id}</span>
              </div>
            )}
          </div>
        </header>

        {/* Active View Viewport (extra bottom padding on mobile for fixed bottom nav) */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {activeView === 'home' && (
            <HomeView
              session={session}
              stats={homeStats}
              attempts={attempts}
              groupSessions={groupSessions}
              firestoreGroupSessions={firestoreGroupSessions}
              groupAttempts={groupAttempts}
              incomingRequests={incomingRequests.filter((r) => r.status === 'pending')}
              roomInvitations={roomInvitations.filter((i) => i.status === 'pending')}
              encouragements={incomingEncouragements}
              syncLoading={workspaceLoading}
              syncError={workspaceSyncError}
              onRetrySync={() => {
                setWorkspaceSyncError(null);
                setSyncNonce((n) => n + 1);
              }}
              onAcceptRoomInvite={handleAcceptRoomInvite}
              onNavigate={navigateTo}
              onSelectAttempt={setInspectedAttempt}
            />
          )}

          {activeView === 'speaking' && (
            <SpeakingHubView
              totalIndividual={attempts.length}
              totalGroup={
                session.isDemo ? groupSessions.length : groupAttempts.length
              }
              onNavigate={navigateTo}
            />
          )}

          {activeView === 'friends' && (
            <FriendsView
              session={session}
              myPublicProfile={publicProfile}
              friendships={friendships}
              incomingRequests={incomingRequests}
              outgoingRequests={outgoingRequests}
              blocks={blocks}
              incomingEncouragements={incomingEncouragements}
              sentEncouragements={sentEncouragements}
              roomInvitations={roomInvitations}
              socialSyncError={socialSyncError}
              attempts={attempts}
              leaderboardPeers={session.isDemo ? DEMO_LEADERBOARD_PEERS : []}
              leaderboardOptIn={leaderboardOptIn}
              onToggleLeaderboardOptIn={handleToggleLeaderboardOptIn}
              onAcceptRoomInvite={handleAcceptRoomInvite}
              onNavigate={navigateTo}
            />
          )}

          {activeView === 'me' && (
            <MeView
              session={session}
              publicProfile={publicProfile}
              privateProfile={privateProfile}
              profileSyncWarning={profileSyncWarning}
              stats={homeStats}
              attempts={attempts}
              groupSessions={groupSessions}
              groupAttempts={groupAttempts}
              vocabulary={vocabulary}
              latestScore={scoreSummary.latestScore}
              achievementSummary={achievementSummary}
              onUpdateProfile={updateMyProfile}
              onNavigate={navigateTo}
              onDataMigrated={refreshUserWorkspace}
            />
          )}

          {activeView === 'practice' && (
            <SpeakingStudioView
              studentId={session.id}
              nextAttemptNumber={attempts.length + 1}
              onAttemptSaved={handleAttemptSaved}
            />
          )}

          {activeView === 'buddy' && (
            <SpeakingBuddyView
              userLevel={homeStats.proficiencyLevel}
              storageScopeKey={session.isDemo ? 'demo' : session.uid || 'guest'}
              savedWordTexts={vocabulary.map((v) => v.word)}
              onSaveVocabularyWord={handleAddVocabularyWord}
            />
          )}

          {activeView === 'group' && (
            <GroupSpeakingView
              session={session}
              myPublicProfile={publicProfile}
              friendships={friendships}
              blocks={blocks}
              incomingRoomInvitations={roomInvitations}
              outgoingRoomInvites={outgoingRoomInvites}
              rooms={rooms}
              firestoreGroupSessions={firestoreGroupSessions}
              firestoreGroupAttempts={groupAttempts}
              userStats={homeStats}
              initialRoomIdToOpen={pendingRoomIdToOpen}
              onClearInitialRoomId={() => setPendingRoomIdToOpen(null)}
              onNavigate={navigateTo}
              userBuddyId={session.role === 'student' ? session.id : lastActiveStudentId}
              userName={session.name}
              buddies={buddies}
              groupSessions={groupSessions}
              onUpdateBuddies={handleUpdateBuddies}
              onSaveGroupSession={handleSaveGroupSession}
            />
          )}

          {activeView === 'performance' && (
            <PerformanceHistoryView
              attempts={attempts}
              groupAttempts={groupAttempts}
              vocabulary={vocabulary}
              stats={homeStats}
              activityDayMap={activityDayMap}
              totalActiveDays={activityStats.totalActiveDays}
              activityLoading={workspaceLoading}
              achievementSummary={achievementSummary}
              onNavigate={navigateTo}
              onSelectAttempt={setInspectedAttempt}
              onAddVocabularyWord={handleAddVocabularyWord}
              onDeleteVocabularyWord={handleDeleteVocabularyWord}
            />
          )}

          {activeView === 'teacher' && canAccessTeacherConsole && (
            <TeacherDashboardView
              students={teacherStudents}
              currentStudentAttempts={attempts}
              currentStudentId={
                session.role === 'student' ? session.id : lastActiveStudentId
              }
              onAddStudent={handleAddTeacherStudent}
              onToggleStudentStatus={handleToggleStudentStatus}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (4 primary sections) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 lg:hidden"
        aria-label="Mobile bottom navigation"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
          {primaryStudentNav.map((item) => {
            const Icon = item.icon;
            const active = isSectionActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'text-[#1E3A8A]'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span
                  className={`px-3 py-1 rounded-xl transition-colors ${
                    active ? 'bg-[#ECFDF5] text-[#10B981]' : ''
                  }`}
                >
                  <Icon className={`w-4 h-4 ${active ? 'text-[#1E3A8A]' : ''}`} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Instant AI Assessment & Historical Feedback Modal */}
      <AttemptDetailModal
        attempt={inspectedAttempt}
        onClose={() => setInspectedAttempt(null)}
        onPracticeAgain={() => navigateTo('practice')}
      />

      {/* Celebratory Badge Unlock Popup (shown after attempt modal closes or immediately on group/streak unlock) */}
      <AchievementUnlockPopup
        badge={
          achievementsReady &&
          !workspaceLoading &&
          !inspectedAttempt &&
          achievementSummary.newlyUnlockedQueue.length > 0
            ? achievementSummary.newlyUnlockedQueue[0]
            : null
        }
        queueTotal={achievementSummary.newlyUnlockedQueue.length}
        onContinue={handleAcknowledgeAchievement}
      />
    </div>
  );
}
