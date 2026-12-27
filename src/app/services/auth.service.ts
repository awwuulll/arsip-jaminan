import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  stripUndefined,
  toJsDate,
} from '../firebase/firebase';
import { OperationType, handleFirestoreError } from '../firebase/firestore-errors';
import { AppUser, UserRole } from '../models';

export interface SessionUser {
  uid: string;
  email: string;
  username: string; // alias email lowercase agar kompatibel dengan komponen eksisting
  displayName: string;
  role: UserRole;
  active: boolean;
}

export interface UpdateUserInput {
  displayName?: string;
  active?: boolean;
  role?: UserRole;
}

const USERS_COLLECTION = 'users';

function mapUserDoc(uid: string, data: Record<string, unknown>): AppUser {
  return {
    uid: String(data['uid'] ?? uid),
    email: String(data['email'] ?? '').toLowerCase(),
    displayName: String(data['displayName'] ?? data['email'] ?? 'Pengguna'),
    role: data['role'] === 'ADMIN' ? 'ADMIN' : 'USER',
    active: Boolean(data['active']),
    createdAt: toJsDate(data['createdAt']),
    updatedAt: data['updatedAt'] ? toJsDate(data['updatedAt']) : undefined,
  };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly currentUser = signal<SessionUser | null>(null);
  readonly authReady = signal(false);
  readonly pendingApprovalUser = signal<{ email: string; displayName: string } | null>(null);

  readonly isLoggedIn = computed(() => {
    const user = this.currentUser();
    return user !== null && user.active;
  });
  readonly isAdmin = computed(() => {
    const user = this.currentUser();
    return user !== null && user.active && user.role === 'ADMIN';
  });

  private initPromise: Promise<void> | null = null;
  private unsubscribeAuth: (() => void) | null = null;
  private syncInFlight: { uid: string; promise: Promise<SessionUser | null> } | null = null;

  /** Inisialisasi listener Firebase Auth dan sinkronkan profil dari Firestore. */
  init(): Promise<void> {
    if (!this.isBrowser) {
      this.authReady.set(true);
      return Promise.resolve();
    }
    if (!this.initPromise) {
      this.initPromise = new Promise<void>((resolve) => {
        let resolved = false;
        this.unsubscribeAuth = onAuthStateChanged(auth, async (fbUser) => {
          try {
            await this.syncFirebaseUser(fbUser);
          } catch (err) {
            console.error('Gagal menyinkronkan profil pengguna:', err);
            this.currentUser.set(null);
          } finally {
            this.authReady.set(true);
            if (!resolved) {
              resolved = true;
              resolve();
            }
          }
        });
      });
    }
    return this.initPromise;
  }

  private syncFirebaseUser(fbUser: User | null): Promise<SessionUser | null> {
    if (!fbUser || !fbUser.email || !fbUser.emailVerified) {
      this.currentUser.set(null);
      this.pendingApprovalUser.set(null);
      return Promise.resolve(null);
    }

    if (this.syncInFlight && this.syncInFlight.uid === fbUser.uid) {
      return this.syncInFlight.promise;
    }

    const promise = this.performSyncFirebaseUser(fbUser).finally(() => {
      if (this.syncInFlight && this.syncInFlight.promise === promise) {
        this.syncInFlight = null;
      }
    });
    this.syncInFlight = { uid: fbUser.uid, promise };
    return promise;
  }

  private async performSyncFirebaseUser(fbUser: User): Promise<SessionUser | null> {
    const email = fbUser.email!.trim().toLowerCase();
    const isBootstrapAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
    const ref = doc(db, USERS_COLLECTION, fbUser.uid);

    let profile: AppUser;
    try {
      profile = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          const displayName = (
            fbUser.displayName?.trim() ||
            email.split('@')[0] ||
            'Pengguna'
          ).slice(0, 120);
          const role: UserRole = isBootstrapAdmin ? 'ADMIN' : 'USER';
          const active = isBootstrapAdmin;
          tx.set(ref, {
            uid: fbUser.uid,
            email,
            displayName,
            role,
            active,
            createdAt: serverTimestamp(),
          });
          return {
            uid: fbUser.uid,
            email,
            displayName,
            role,
            active,
            createdAt: new Date(),
          };
        }

        const existing = mapUserDoc(snap.id, snap.data() as Record<string, unknown>);
        if (isBootstrapAdmin && (existing.role !== 'ADMIN' || !existing.active)) {
          tx.update(ref, {
            role: 'ADMIN',
            active: true,
            updatedAt: serverTimestamp(),
          });
          return { ...existing, role: 'ADMIN' as const, active: true };
        }
        return existing;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${USERS_COLLECTION}/${fbUser.uid}`);
    }

    if (!profile.active) {
      this.currentUser.set(null);
      this.pendingApprovalUser.set({ email: profile.email, displayName: profile.displayName });
      return null;
    }

    const session: SessionUser = {
      uid: profile.uid,
      email: profile.email,
      username: profile.email,
      displayName: profile.displayName,
      role: profile.role,
      active: profile.active,
    };
    this.pendingApprovalUser.set(null);
    this.currentUser.set(session);
    return session;
  }

  /** Login menggunakan Google Sign-In popup. */
  async loginWithGoogle(): Promise<SessionUser> {
    if (!this.isBrowser) {
      throw new Error('Login hanya tersedia di browser.');
    }
    const credential = await signInWithPopup(auth, googleProvider);
    const session = await this.syncFirebaseUser(credential.user);
    if (!session) {
      const pending = this.pendingApprovalUser();
      if (pending) {
        throw new Error(
          `Akun Google (${pending.email}) sudah terdaftar tetapi belum diaktifkan oleh Admin.`,
        );
      }
      throw new Error('Email Google Anda belum terverifikasi atau gagal dimuat.');
    }
    return session;
  }

  async logout(): Promise<void> {
    this.currentUser.set(null);
    this.pendingApprovalUser.set(null);
    if (this.isBrowser && auth.currentUser) {
      await signOut(auth);
    }
  }

  async listUsers(): Promise<AppUser[]> {
    await this.init();
    if (!this.isAdmin()) return [];
    try {
      const q = query(collection(db, USERS_COLLECTION), limit(200));
      const snap = await getDocs(q);
      const users = snap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>));
      return users.sort((a, b) => {
        if (a.role !== b.role) return a.role === 'ADMIN' ? -1 : 1;
        if (a.active !== b.active) return a.active ? 1 : -1; // Pending di atas untuk memudahkan aktivasi
        return a.email.localeCompare(b.email, 'id-ID');
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, USERS_COLLECTION);
    }
  }

  async countRegularUsers(): Promise<number> {
    await this.init();
    if (!this.isAdmin()) return 0;
    try {
      const q = query(
        collection(db, USERS_COLLECTION),
        where('role', '==', 'USER'),
        limit(200),
      );
      const snap = await getDocs(q);
      return snap.size;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, USERS_COLLECTION);
    }
  }

  async updateUser(uid: string, patch: UpdateUserInput): Promise<void> {
    await this.init();
    const ref = doc(db, USERS_COLLECTION, uid);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `${USERS_COLLECTION}/${uid}`);
    }
    if (!snap.exists()) {
      throw new Error('Akun pengguna tidak ditemukan.');
    }
    const target = mapUserDoc(snap.id, snap.data() as Record<string, unknown>);

    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };

    if (patch.displayName !== undefined) {
      const cleanName = patch.displayName.trim().slice(0, 120);
      if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
      updates['displayName'] = cleanName;
    }

    if (patch.active !== undefined) {
      if (target.role === 'ADMIN' && !patch.active) {
        throw new Error('Akun Super User (Admin) tidak dapat dinonaktifkan.');
      }
      updates['active'] = patch.active;
    }

    if (patch.role !== undefined) {
      if (target.email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() && patch.role !== 'ADMIN') {
        throw new Error('Peran Admin utama tidak dapat diturunkan.');
      }
      updates['role'] = patch.role;
    }

    try {
      await updateDoc(ref, stripUndefined(updates));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${USERS_COLLECTION}/${uid}`);
    }

    const session = this.currentUser();
    if (session && session.uid === uid) {
      this.currentUser.set({
        ...session,
        displayName: (updates['displayName'] as string) ?? session.displayName,
        role: (updates['role'] as UserRole) ?? session.role,
        active: (updates['active'] as boolean) ?? session.active,
      });
    }
  }

  async deleteUser(uid: string): Promise<void> {
    await this.init();
    const ref = doc(db, USERS_COLLECTION, uid);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `${USERS_COLLECTION}/${uid}`);
    }
    if (!snap.exists()) {
      throw new Error('Akun pengguna tidak ditemukan.');
    }
    const target = mapUserDoc(snap.id, snap.data() as Record<string, unknown>);
    if (target.role === 'ADMIN') {
      throw new Error('Akun Super User (Admin) tidak dapat dihapus.');
    }
    const session = this.currentUser();
    if (session && session.uid === uid) {
      throw new Error('Tidak dapat menghapus akun yang sedang login.');
    }
    try {
      await deleteDoc(ref);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${USERS_COLLECTION}/${uid}`);
    }
  }

  destroy(): void {
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
  }
}
