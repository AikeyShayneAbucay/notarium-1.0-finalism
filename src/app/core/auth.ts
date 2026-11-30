import { Injectable, inject } from '@angular/core';
import { StorageService } from './storage';
import { SupabaseService } from './supabase';
import { User, Role } from './models';

const USERS_KEY = 'notarixp.users';
const USER_KEY = 'notarixp.session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private store = inject(StorageService);
  private sb = inject(SupabaseService);

  users: User[] = [];
  user: User | null = null;

  constructor() {
    this.users = this.store.read<User[] | null>(USERS_KEY, null) ?? this.seed();
    this.store.write(USERS_KEY, this.users);
    this.user = this.store.read<User | null>(USER_KEY, null);
    if (this.user) {
      const seedMatch = this.seed().find((u) => u.email.toLowerCase() === this.user?.email.toLowerCase());
      if (seedMatch && !this.user.authUserId) {
        this.user.authUserId = seedMatch.authUserId;
      }
      this.ensureSupabaseSession();
    }
    this.syncFromSupabase();
  }

  async syncFromSupabase(): Promise<void> {
    try {
      const { data, error } = await this.sb.client
        .from('profiles')
        .select('*')
        .order('id', { ascending: true });
      if (!error && data && data.length > 0) {
        const fetched: User[] = data.map((p) => ({
          id: Number(p.id),
          name: p.name,
          email: p.email,
          password: p.password || '',
          role: p.role as Role,
          authUserId: p.auth_user_id || undefined,
        }));
        this.users = fetched.map((fu) => {
          const local = this.users.find((u) => u.email.toLowerCase() === fu.email.toLowerCase());
          return local?.password ? { ...fu, password: local.password } : fu;
        });
        this.store.write(USERS_KEY, this.users);
        if (this.user) {
          const matched = this.users.find((u) => u.email.toLowerCase() === this.user?.email.toLowerCase());
          if (matched && matched.authUserId && !this.user.authUserId) {
            this.user.authUserId = matched.authUserId;
            this.store.write(USER_KEY, this.user);
          }
        }
      }
    } catch {}
  }

  private seed(): User[] {
    return [
      { id: 1, name: 'Administrator', email: 'admin@notarium.com', password: 'admin123', role: 'admin', authUserId: '4e8e6cdd-5efc-45a7-a4e1-10c4fc264f72' },
      { id: 2, name: 'Jay Ann Bayarcal', email: 'secretary@notarium.com', password: 'staff123', role: 'staff', authUserId: '3cdec896-8894-4f7f-b0be-1cc76d22e22b' },
    ];
  }

  
  private sessionReady = false;
  private sessionPromise: Promise<string | null> | null = null;

  async ensureSupabaseSession(): Promise<string | null> {
    const u = this.user;
    if (!u) return null;
    if (this.sessionReady && u.authUserId) {
      return u.authUserId;
    }
    if (this.sessionPromise) {
      return this.sessionPromise;
    }

    this.sessionPromise = (async () => {
      try {
        const { data: { session } } = await this.sb.client.auth.getSession();
        if (session?.user) {
          u.authUserId = session.user.id;
          this.store.write(USER_KEY, u);
          this.sessionReady = true;
          return session.user.id;
        }

        const { data, error } = await this.sb.client.auth.signInWithPassword({
          email: u.email,
          password: u.password,
        });
        if (!error && data.user) {
          u.authUserId = data.user.id;
          this.store.write(USER_KEY, u);
          this.sessionReady = true;
          return data.user.id;
        }
      } catch {
      } finally {
        this.sessionPromise = null;
      }
      return u.authUserId || null;
    })();

    return this.sessionPromise;
  }

  isAdmin(): boolean {
    return this.user?.role === 'admin';
  }

  login(email: string, password: string): boolean {
    const found = this.users.find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    );
    if (!found) return false;
    this.user = found;
    this.store.write(USER_KEY, found);
    this.sessionReady = false;
    this.sessionPromise = null;
    this.ensureSupabaseSession();
    return true;
  }

  logout(): void {
    this.user = null;
    this.sessionReady = false;
    this.sessionPromise = null;
    localStorage.removeItem(USER_KEY);
    this.sb.client.auth.signOut().then(() => {}, () => {});
  }

  /** Returns an error message, or null on success. */
  addStaff(name: string, email: string, password: string): string | null {
    if (!name.trim() || !email.trim() || !password.trim()) {
      return 'All fields are required.';
    }
    if (this.users.some((u) => u.email.toLowerCase() === email.trim().toLowerCase())) {
      return 'An account with this email address already exists.';
    }
    const nextId = this.users.reduce((m, u) => Math.max(m, u.id), 0) + 1;
    const newStaff: User = { id: nextId, name: name.trim(), email: email.trim(), password, role: 'staff' };
    this.users = [...this.users, newStaff];
    this.store.write(USERS_KEY, this.users);

    this.sb.client
      .from('profiles')
      .insert({
        id: nextId,
        name: newStaff.name,
        email: newStaff.email,
        role: newStaff.role,
        password: newStaff.password,
      })
      .then(() => {}, () => {});

    return null;
  }

  removeStaff(id: number): void {
    this.users = this.users.filter((u) => u.id !== id);
    this.store.write(USERS_KEY, this.users);

    this.sb.client
      .from('profiles')
      .delete()
      .eq('id', id)
      .then(() => {}, () => {});
  }
}
