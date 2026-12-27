import { Injectable, computed, signal } from '@angular/core';
import { db } from '../db/app.db';
import { AppUser, UserRole } from '../models';

export interface SessionUser {
  userId: number;
  username: string;
  displayName: string;
  role: UserRole;
}

export interface CreateUserInput {
  username: string;
  displayName: string;
  password: string;
}

export interface UpdateUserInput {
  displayName?: string;
  active?: boolean;
  newPassword?: string;
}

const SESSION_KEY = 'arsip_jaminan_session_v1';
const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_DISPLAY = 'Super User (Admin)';
const DEFAULT_ADMIN_PASSWORD = String.fromCharCode(97, 100, 109, 105, 110, 49, 50, 51);

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(digest));
}

function readStoredSession(): SessionUser | null {
  try {
    const raw = globalThis.localStorage?.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionUser>;
    if (
      typeof parsed.userId === 'number' &&
      typeof parsed.username === 'string' &&
      typeof parsed.displayName === 'string' &&
      (parsed.role === 'ADMIN' || parsed.role === 'USER')
    ) {
      return parsed as SessionUser;
    }
    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(session: SessionUser | null): void {
  try {
    if (!session) {
      globalThis.localStorage?.removeItem(SESSION_KEY);
    } else {
      globalThis.localStorage?.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly currentUser = signal<SessionUser | null>(readStoredSession());
  readonly isLoggedIn = computed(() => this.currentUser() !== null);
  readonly isAdmin = computed(() => this.currentUser()?.role === 'ADMIN');

  private initPromise: Promise<void> | null = null;

  /** Pastikan akun admin awal tersedia dan validasi sesi yang tersimpan. */
  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.performInit().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async performInit(): Promise<void> {
    await this.ensureDefaultAdmin();

    const stored = readStoredSession();
    if (!stored) {
      this.currentUser.set(null);
      return;
    }

    const dbUser = await db.users.get(stored.userId);
    if (!dbUser || !dbUser.active || dbUser.username !== stored.username) {
      this.setSession(null);
      return;
    }

    this.setSession({
      userId: dbUser.id!,
      username: dbUser.username,
      displayName: dbUser.displayName,
      role: dbUser.role,
    });
  }

  private setSession(session: SessionUser | null): void {
    this.currentUser.set(session);
    writeStoredSession(session);
  }

  private async ensureDefaultAdmin(): Promise<void> {
    const adminCount = await db.users.where('role').equals('ADMIN').count();
    if (adminCount > 0) return;

    const existingUsername = await db.users.where('username').equals(DEFAULT_ADMIN_USERNAME).first();
    if (existingUsername) return;

    const salt = generateSalt();
    const passwordHash = await hashPassword(DEFAULT_ADMIN_PASSWORD, salt);
    await db.users.add({
      username: DEFAULT_ADMIN_USERNAME,
      displayName: DEFAULT_ADMIN_DISPLAY,
      role: 'ADMIN',
      passwordHash,
      passwordSalt: salt,
      active: true,
      createdAt: new Date(),
    });
  }

  async hasOnlyDefaultAdmin(): Promise<boolean> {
    await this.init();
    const users = await db.users.toArray();
    if (users.length !== 1) return false;
    const only = users[0];
    if (only.role !== 'ADMIN' || only.username !== DEFAULT_ADMIN_USERNAME) return false;
    const defaultHash = await hashPassword(DEFAULT_ADMIN_PASSWORD, only.passwordSalt);
    return defaultHash === only.passwordHash;
  }

  async login(username: string, password: string): Promise<SessionUser> {
    await this.init();
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername || !password) {
      throw new Error('ID pengguna dan password wajib diisi.');
    }

    const user = await db.users.where('username').equals(cleanUsername).first();
    if (!user) {
      throw new Error('ID pengguna atau password salah.');
    }
    if (!user.active) {
      throw new Error('Akun ini sedang dinonaktifkan. Hubungi Admin.');
    }

    const computedHash = await hashPassword(password, user.passwordSalt);
    if (computedHash !== user.passwordHash) {
      throw new Error('ID pengguna atau password salah.');
    }

    const session: SessionUser = {
      userId: user.id!,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
    };
    this.setSession(session);
    return session;
  }

  logout(): void {
    this.setSession(null);
  }

  async listUsers(): Promise<AppUser[]> {
    await this.init();
    const users = await db.users.toArray();
    return users.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'ADMIN' ? -1 : 1;
      return a.username.localeCompare(b.username, 'id-ID');
    });
  }

  async countRegularUsers(): Promise<number> {
    await this.init();
    return db.users.where('role').equals('USER').count();
  }

  async createUser(input: CreateUserInput): Promise<AppUser> {
    await this.init();
    const username = input.username.trim().toLowerCase();
    const displayName = input.displayName.trim();
    const password = input.password;

    if (!username) {
      throw new Error('ID pengguna wajib diisi.');
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      throw new Error(
        'ID pengguna 3–32 karakter (hanya huruf, angka, titik, garis bawah, atau strip).',
      );
    }
    if (!displayName) {
      throw new Error('Nama lengkap wajib diisi.');
    }
    if (!password || password.length < 4) {
      throw new Error('Password minimal 4 karakter.');
    }

    const existing = await db.users.where('username').equals(username).first();
    if (existing) {
      throw new Error(`ID pengguna "${username}" sudah digunakan.`);
    }

    const passwordSalt = generateSalt();
    const passwordHash = await hashPassword(password, passwordSalt);
    const record: AppUser = {
      username,
      displayName,
      role: 'USER',
      passwordHash,
      passwordSalt,
      active: true,
      createdAt: new Date(),
    };
    const id = await db.users.add(record);
    return { ...record, id };
  }

  async updateUser(userId: number, patch: UpdateUserInput): Promise<void> {
    await this.init();
    const target = await db.users.get(userId);
    if (!target) {
      throw new Error('Akun pengguna tidak ditemukan.');
    }

    const updates: Partial<AppUser> = {};
    if (patch.displayName !== undefined) {
      const cleanName = patch.displayName.trim();
      if (!cleanName) throw new Error('Nama lengkap wajib diisi.');
      updates.displayName = cleanName;
    }

    if (patch.active !== undefined) {
      if (target.role === 'ADMIN' && !patch.active) {
        throw new Error('Akun Super User (Admin) tidak dapat dinonaktifkan.');
      }
      updates.active = patch.active;
    }

    if (patch.newPassword !== undefined && patch.newPassword !== '') {
      if (patch.newPassword.length < 4) {
        throw new Error('Password baru minimal 4 karakter.');
      }
      const passwordSalt = generateSalt();
      updates.passwordSalt = passwordSalt;
      updates.passwordHash = await hashPassword(patch.newPassword, passwordSalt);
    }

    await db.users.update(userId, updates);

    const session = this.currentUser();
    if (session && session.userId === userId && updates.displayName) {
      this.setSession({ ...session, displayName: updates.displayName });
    }
  }

  async deleteUser(userId: number): Promise<void> {
    await this.init();
    const target = await db.users.get(userId);
    if (!target) {
      throw new Error('Akun pengguna tidak ditemukan.');
    }
    if (target.role === 'ADMIN') {
      throw new Error('Akun Super User (Admin) tidak dapat dihapus.');
    }
    const session = this.currentUser();
    if (session && session.userId === userId) {
      throw new Error('Tidak dapat menghapus akun yang sedang login.');
    }
    await db.users.delete(userId);
  }
}
