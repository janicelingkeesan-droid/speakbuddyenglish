import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, testFirestoreConnection } from '../firebase';
import {
  AvailabilityStatus,
  AvatarId,
  StudentPrivateProfile,
  StudentPublicProfile,
  UserRole,
  UserSession,
} from '../types';
import { loadSession, saveSession } from '../utils/storage';
import {
  createEmptyStudentStats,
  deriveDisplayNameFromUser,
  deriveStudentIdCandidates,
  ensureStudentProfile,
  updateStudentProfile,
} from '../services/profileService';

interface AuthContextValue {
  firebaseUser: User | null;
  session: UserSession | null;
  publicProfile: StudentPublicProfile | null;
  privateProfile: StudentPrivateProfile | null;
  profileSyncWarning: string | null;
  authReady: boolean;
  firestoreConnected: boolean | null;
  signInWithEmail: (email: string, password: string) => Promise<UserRole>;
  signUpStudentWithEmail: (
    name: string,
    email: string,
    password: string
  ) => Promise<void>;
  updateMyProfile: (updates: {
    displayName: string;
    avatarId: AvatarId;
    availability: AvailabilityStatus;
  }) => Promise<void>;
  refreshProfile: () => Promise<void>;
  startDemoSession: (role: UserRole) => Promise<void>;
  switchDemoRole: (role: UserRole) => void;
  startGuestSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const DEMO_SESSIONS: Record<UserRole, UserSession> = {
  student: {
    id: 'SB-2048',
    name: 'Aisyah Rahman (Demo)',
    email: 'demo.student@speakbuddy.edu',
    avatarId: 'mint-wave',
    availability: 'online',
    role: 'student',
    isDemo: true,
    authProvider: 'demo',
  },
  teacher: {
    id: 'TCH-104',
    name: 'Dr. Farah Aziz (Demo)',
    email: 'demo.teacher@speakbuddy.edu',
    avatarId: 'navy-owl',
    availability: 'online',
    role: 'teacher',
    isDemo: true,
    authProvider: 'demo',
  },
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact your administrator.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/operation-not-allowed':
      return 'Email/Password authentication is not yet enabled in the Firebase Console (Authentication > Sign-in method).';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase Authentication. Please check your connection.';
    default:
      return 'Authentication failed. Please check your details and try again.';
  }
}

function buildFallbackProfiles(
  user: User,
  preferredName?: string
): {
  session: UserSession;
  publicProfile: StudentPublicProfile;
  privateProfile: StudentPrivateProfile;
} {
  const studentId = deriveStudentIdCandidates(user.uid)[0];
  const displayName = deriveDisplayNameFromUser(user, preferredName);
  const createdISO = user.metadata?.creationTime
    ? new Date(user.metadata.creationTime).toISOString()
    : new Date().toISOString();

  const publicProfile: StudentPublicProfile = {
    uid: user.uid,
    studentId,
    displayName,
    avatarId: 'navy-owl',
    availability: 'online',
    role: 'student',
    createdAtISO: createdISO,
    updatedAtISO: createdISO,
  };

  const privateProfile: StudentPrivateProfile = {
    uid: user.uid,
    studentId,
    email: user.email || '',
    role: 'student',
    stats: createEmptyStudentStats(),
    createdAtISO: createdISO,
    updatedAtISO: createdISO,
  };

  const session: UserSession = {
    id: studentId,
    uid: user.uid,
    name: displayName,
    email: user.email || '',
    avatarId: 'navy-owl',
    availability: 'online',
    role: 'student',
    isDemo: false,
    authProvider: 'firebase',
  };

  return { session, publicProfile, privateProfile };
}

function buildSessionFromProfiles(
  user: User,
  publicProfile: StudentPublicProfile,
  role: UserRole
): UserSession {
  return {
    id: publicProfile.studentId,
    uid: user.uid,
    name: publicProfile.displayName,
    email: user.email || '',
    avatarId: publicProfile.avatarId,
    availability: publicProfile.availability,
    role,
    isDemo: false,
    authProvider: 'firebase',
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<UserSession | null>(null);
  const [publicProfile, setPublicProfile] = useState<StudentPublicProfile | null>(null);
  const [privateProfile, setPrivateProfile] = useState<StudentPrivateProfile | null>(
    null
  );
  const [profileSyncWarning, setProfileSyncWarning] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [firestoreConnected, setFirestoreConnected] = useState<boolean | null>(
    null
  );

  const hydrateFirebaseUser = async (
    user: User,
    preferredName?: string
  ): Promise<UserRole> => {
    try {
      const ensured = await ensureStudentProfile(user, preferredName);
      setPublicProfile(ensured.publicProfile);
      setPrivateProfile(ensured.privateProfile);
      setProfileSyncWarning(null);
      setSession(buildSessionFromProfiles(user, ensured.publicProfile, ensured.role));
      return ensured.role;
    } catch (err) {
      const fb = buildFallbackProfiles(user, preferredName);
      setPublicProfile(fb.publicProfile);
      setPrivateProfile(fb.privateProfile);
      setSession(fb.session);
      setProfileSyncWarning(
        err instanceof Error && err.message.toLowerCase().includes('permission')
          ? 'Firestore Security Rules blocked profile sync. Deploy firestore.rules in Firebase Console.'
          : 'Unable to reach Cloud Firestore profile storage right now.'
      );
      return 'student';
    }
  };

  useEffect(() => {
    let active = true;

    void testFirestoreConnection().then((result) => {
      if (active) {
        setFirestoreConnected(result.connected && !result.offline);
      }
    });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (user) {
        setFirebaseUser(user);
        saveSession(null);
        await hydrateFirebaseUser(user);
        if (!active) return;
      } else {
        setFirebaseUser(null);
        setPublicProfile(null);
        setPrivateProfile(null);
        setProfileSyncWarning(null);
        const existingLocal = loadSession();
        if (existingLocal && existingLocal.isDemo) {
          const demoRole: UserRole =
            existingLocal.role === 'teacher' ? 'teacher' : 'student';
          setSession(DEMO_SESSIONS[demoRole]);
        } else if (
          existingLocal &&
          existingLocal.authProvider === 'guest' &&
          !existingLocal.isDemo
        ) {
          setSession({
            ...existingLocal,
            role: 'student',
            isDemo: false,
            authProvider: 'guest',
          });
        } else {
          if (existingLocal) {
            saveSession(null);
          }
          setSession(null);
        }
      }

      setAuthReady(true);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithEmail = async (
    email: string,
    password: string
  ): Promise<UserRole> => {
    try {
      saveSession(null);
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      setFirebaseUser(cred.user);
      return await hydrateFirebaseUser(cred.user);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  };

  const signUpStudentWithEmail = async (
    name: string,
    email: string,
    password: string
  ): Promise<void> => {
    try {
      saveSession(null);
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const cleanName = name.trim();
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }
      setFirebaseUser(cred.user);
      await hydrateFirebaseUser(cred.user, cleanName);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  };

  const updateMyProfile = async (updates: {
    displayName: string;
    avatarId: AvatarId;
    availability: AvailabilityStatus;
  }): Promise<void> => {
    if (!firebaseUser || !session || session.isDemo) {
      throw new Error('Profile editing is only available for signed-in student accounts.');
    }
    const updated = await updateStudentProfile({
      user: firebaseUser,
      studentId: session.id,
      displayName: updates.displayName,
      avatarId: updates.avatarId,
      availability: updates.availability,
    });
    setSession((prev) =>
      prev
        ? {
            ...prev,
            name: updated.displayName,
            avatarId: updated.avatarId,
            availability: updated.availability,
          }
        : prev
    );
    setPublicProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: updated.displayName,
            avatarId: updated.avatarId,
            availability: updated.availability,
            updatedAtISO: updated.updatedAtISO,
          }
        : prev
    );
  };

  const refreshProfile = async (): Promise<void> => {
    if (firebaseUser) {
      await hydrateFirebaseUser(firebaseUser);
    }
  };

  const startDemoSession = async (role: UserRole): Promise<void> => {
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut errors when switching to isolated demo session
      }
    }
    const demoSession = DEMO_SESSIONS[role];
    saveSession(demoSession);
    setFirebaseUser(null);
    setPublicProfile(null);
    setPrivateProfile(null);
    setProfileSyncWarning(null);
    setSession(demoSession);
  };

  const switchDemoRole = (targetRole: UserRole): void => {
    if (!session || !session.isDemo || firebaseUser) return;
    const nextDemo = DEMO_SESSIONS[targetRole];
    saveSession(nextDemo);
    setSession(nextDemo);
  };

  const startGuestSession = async (): Promise<void> => {
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut errors when starting guest mode
      }
    }
    const guestSession: UserSession = {
      id: 'GUEST',
      name: 'Guest Student',
      email: '',
      role: 'student',
      isDemo: false,
      authProvider: 'guest',
    };

    saveSession(guestSession);
    setFirebaseUser(null);
    setPublicProfile(null);
    setPrivateProfile(null);
    setProfileSyncWarning(null);
    setSession(guestSession);
  };

  const logout = async (): Promise<void> => {
    saveSession(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    setFirebaseUser(null);
    setPublicProfile(null);
    setPrivateProfile(null);
    setProfileSyncWarning(null);
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        session,
        publicProfile,
        privateProfile,
        profileSyncWarning,
        authReady,
        firestoreConnected,
        signInWithEmail,
        signUpStudentWithEmail,
        updateMyProfile,
        refreshProfile,
        startDemoSession,
        switchDemoRole,
        startGuestSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
