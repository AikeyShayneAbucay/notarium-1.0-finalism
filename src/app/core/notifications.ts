import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase';
import { ClientAuthService } from './client-auth';
import { AuthService } from './auth';

export type NotificationType =
  | 'appointment_submitted'
  | 'appointment_approved'
  | 'appointment_rejected'
  | 'appointment_rescheduled'
  | 'appointment_completed'
  | 'appointment_cancelled'
  | 'document_request_submitted'
  | 'document_request_under_review'
  | 'document_request_additional_requirements'
  | 'document_request_processing'
  | 'document_request_ready_for_release'
  | 'document_request_completed'
  | 'document_request_rejected';

export interface InAppNotification {
  id: number;
  userId: string;
  title: string;
  message: string;
  notificationType: NotificationType;
  relatedAppointmentId?: number | null;
  relatedDocumentRequestId?: number | null;
  isRead: boolean;
  recipientRole?: string | null;
  actorUserId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  eventDetails?: Record<string, any> | null;
  createdAt: string;
}

interface NotificationRow {
  id: number;
  user_id: string;
  title: string;
  message: string;
  notification_type: string;
  related_appointment_id: number | null;
  related_document_request_id: number | null;
  is_read: boolean;
  recipient_role?: string | null;
  actor_user_id?: string | null;
  actor_name?: string | null;
  actor_role?: string | null;
  event_details?: Record<string, any> | null;
  created_at: string;
}

function fromRow(r: NotificationRow): InAppNotification {
  return {
    id: Number(r.id),
    userId: r.user_id,
    title: r.title || 'Notification',
    message: r.message || '',
    notificationType: (r.notification_type || 'appointment_submitted') as NotificationType,
    relatedAppointmentId: r.related_appointment_id,
    relatedDocumentRequestId: r.related_document_request_id,
    isRead: !!r.is_read,
    recipientRole: r.recipient_role || null,
    actorUserId: r.actor_user_id || null,
    actorName: r.actor_name || null,
    actorRole: r.actor_role || null,
    eventDetails: r.event_details || null,
    createdAt: r.created_at,
  };
}

export interface EmailDispatchParams {
  eventType: NotificationType;
  userId: string;
  clientEmail: string;
  clientName: string;
  referenceNo: string;
  documentType?: string;
  status?: string;
  previousStatus?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  previousDate?: string;
  previousTime?: string;
  remarks?: string;
  uniqueEventKey: string;
  notificationTitle: string;
  notificationMessage: string;
  appointmentId?: number;
  documentRequestId?: number;
}

export interface EmailDispatchResult {
  inAppCreated: boolean;
  emailStatus: 'accepted' | 'pending' | 'failed' | 'already_sent' | 'skipped';
  providerId?: string;
  message: string;
  error?: string;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private sb = inject(SupabaseService);
  private clientAuth = inject(ClientAuthService);

  /** Live unread count signal for client portal badge */
  unreadCount = signal<number>(0);
  private staffAuth = inject(AuthService);

  /** Pre-loaded notifications for instant display on first click */
  staffNotifications = signal<InAppNotification[]>([]);
  /** Live unread count signal for Staff and Admin dashboard topbar */
  staffUnreadCount = signal<number>(0);
  /** Loading state for notifications fetch */
  staffLoading = signal<boolean>(false);
  /** Error message if notifications request fails */
  staffError = signal<string | null>(null);

  private staffLoadedOnce = false;
  private staffChannel: any = null;
  /** In-memory deduplication set to prevent burst duplicate dispatches */
  private recentDispatches = new Set<string>();

  /**
   * Preloads or refreshes notifications for Staff/Admin in the background.
   * If silent is true, refreshes without flashing the loading indicator.
   */
  async loadStaffNotifications(silent = false): Promise<void> {
    if (!silent && !this.staffLoadedOnce && this.staffNotifications().length === 0) {
      this.staffLoading.set(true);
    }
    this.staffError.set(null);

    try {
      await this.staffAuth.ensureSupabaseSession();
      const staffUser = this.staffAuth.user;
      if (!staffUser) {
        this.staffError.set('Staff session required.');
        return;
      }

      let query = this.sb.client
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(40);

      if (staffUser.authUserId) {
        query = query.eq('user_id', staffUser.authUserId);
      }

      const { data, error } = await query;
      if (error) {
        this.staffError.set(error.message);
        return;
      }

      const items = (data || []).map((r) => fromRow(r as NotificationRow));
      this.staffNotifications.set(items);
      const unread = items.filter((i) => !i.isRead).length;
      this.staffUnreadCount.set(unread);
      this.staffLoadedOnce = true;
    } catch (err: unknown) {
      this.staffError.set(err instanceof Error ? err.message : 'Failed to fetch notifications.');
    } finally {
      this.staffLoading.set(false);
    }
  }

  /**
   * Retrieves notifications for the currently logged-in Staff or Admin user.
   * Returns preloaded items immediately if already cached, and triggers background refresh.
   */
  async listForStaff(): Promise<{ items: InAppNotification[]; error: string | null }> {
    if (!this.staffLoadedOnce) {
      await this.loadStaffNotifications(false);
    } else {
      this.loadStaffNotifications(true); // background refresh
    }
    return { items: this.staffNotifications(), error: this.staffError() };
  }

  /**
   * Refreshes the unread count signal for the staff/admin user.
   */
  async refreshStaffUnreadCount(): Promise<number> {
    try {
      const staffUser = this.staffAuth.user;
      if (!staffUser || !staffUser.authUserId) {
        this.staffUnreadCount.set(0);
        return 0;
      }

      const { count, error } = await this.sb.client
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', staffUser.authUserId)
        .eq('is_read', false);

      if (!error && count !== null) {
        this.staffUnreadCount.set(count);
        return count;
      }
    } catch {}
    return 0;
  }

  /**
   * Marks all notifications of the current staff member as read.
   * Optimistically updates the UI in 0ms and persists to Supabase.
   */
  async markAllStaffAsRead(): Promise<string | null> {
    const staffUser = this.staffAuth.user;
    if (!staffUser || !staffUser.authUserId) return 'Not authenticated';

    // Optimistic UI update: instantly mark all as read
    this.staffNotifications.update((list) =>
      list.map((item) => ({ ...item, isRead: true }))
    );
    this.staffUnreadCount.set(0);

    try {
      await this.staffAuth.ensureSupabaseSession();

      // 1. Try helper RPC
      const { error: rpcErr } = await this.sb.client.rpc('mark_all_notifications_read');
      if (!rpcErr) {
        return null;
      }

      // 2. Direct table update fallback
      const { error } = await this.sb.client
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', staffUser.authUserId)
        .eq('is_read', false);

      if (!error) {
        return null;
      }
      return error.message;
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Failed to mark all as read.';
    }
  }

  /**
   * Subscribes to real-time notification changes for Staff/Admin dashboard.
   * When new notifications arrive, immediately prepends them to staffNotifications
   * so they appear live in the dropdown without reopening it!
   */
  subscribeToStaff(callback?: () => void): () => void {
    const staffUser = this.staffAuth.user;
    if (!staffUser) return () => {};

    // Remove existing channel to prevent duplicate subscriptions
    if (this.staffChannel) {
      try {
        this.sb.client.removeChannel(this.staffChannel);
      } catch {}
      this.staffChannel = null;
    }

    const adminUuid = '4e8e6cdd-5efc-45a7-a4e1-10c4fc264f72';
    const staffUuid = '3cdec896-8894-4f7f-b0be-1cc76d22e22b';
    let authId = staffUser.authUserId;
    if (!authId) {
      authId = staffUser.role === 'admin' ? adminUuid : staffUuid;
      staffUser.authUserId = authId;
    }

    const channelId = 'staff-notifs-' + (authId ? authId.substring(0, 8) : 'general') + '-' + Math.random().toString(36).substring(2, 6);

    const filterConfig = authId
      ? { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + authId }
      : { event: '*', schema: 'public', table: 'notifications' };

    this.staffChannel = this.sb.client
      .channel(channelId)
      .on(
        'postgres_changes',
        filterConfig as any,
        (payload: any) => {
          if (payload && payload.eventType === 'INSERT' && payload.new) {
            const newNotif = fromRow(payload.new as NotificationRow);
            this.staffNotifications.update((list) => {
              if (list.some((item) => item.id === newNotif.id)) return list;
              return [newNotif, ...list];
            });
            if (!newNotif.isRead) {
              this.staffUnreadCount.update((c) => c + 1);
            }
          } else if (payload && payload.eventType === 'UPDATE' && payload.new) {
            const updated = fromRow(payload.new as NotificationRow);
            this.staffNotifications.update((list) =>
              list.map((item) => (item.id === updated.id ? updated : item))
            );
            const unread = this.staffNotifications().filter((i) => !i.isRead).length;
            this.staffUnreadCount.set(unread);
          } else {
            this.loadStaffNotifications(true);
          }
          callback?.();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'appointments' },
        () => {
          // Real-time synchronization: when a client submits an appointment, refresh staff notifications
          this.loadStaffNotifications(true);
        }
      )
      .subscribe();

    return () => {
      if (this.staffChannel) {
        try {
          this.sb.client.removeChannel(this.staffChannel);
        } catch {}
        this.staffChannel = null;
      }
    };
  }

  /**
   * Dispatches persistent notifications to Admin and/or Staff accounts based on role rules.
   * - 'admin_only': Only goes to Admin profiles (e.g. Staff approvals, Staff rejections, Staff reschedules)
   * - 'all_staff': Goes to BOTH Admin and Staff (e.g. New appointment booking, Client cancellation)
   */
  async notifyStaff(p: {
    title: string;
    message: string;
    type: NotificationType;
    appointmentId?: number;
    documentRequestId?: number;
    targetRole?: 'admin_only' | 'all_staff';
    actorName?: string;
    actorRole?: string;
    actorUserId?: string;
    eventDetails?: Record<string, any>;
  }): Promise<void> {
    const dedupKey = p.type + '_' + (p.appointmentId ?? '') + '_' + p.title + '_' + (p.actorName ?? '');
    if (this.recentDispatches.has(dedupKey)) {
      return; // Deduplicated
    }
    this.recentDispatches.add(dedupKey);
    setTimeout(() => this.recentDispatches.delete(dedupKey), 12000);

    const targetMode = p.targetRole ?? 'all_staff';

    try {
      // Find all staff & admin profile UUIDs
      const { data: profiles, error } = await this.sb.client
        .from('profiles')
        .select('auth_user_id, role, name, email');

      const adminUuid = '4e8e6cdd-5efc-45a7-a4e1-10c4fc264f72';
      const staffUuid = '3cdec896-8894-4f7f-b0be-1cc76d22e22b';

      let targets: { userId: string; role: string }[] = [];

      if (!error && profiles && profiles.length > 0) {
        for (const pr of profiles) {
          if (!pr.auth_user_id) continue;
          const role = (pr.role || '').toLowerCase();
          if (targetMode === 'admin_only') {
            if (role === 'admin') {
              targets.push({ userId: pr.auth_user_id, role: 'admin' });
            }
          } else {
            if (role === 'admin' || role === 'staff') {
              targets.push({ userId: pr.auth_user_id, role });
            }
          }
        }
      }

      // Fallback known UUIDs if profiles table is empty or unlinked
      if (targets.length === 0) {
        if (targetMode === 'admin_only') {
          targets = [{ userId: adminUuid, role: 'admin' }];
        } else {
          targets = [
            { userId: adminUuid, role: 'admin' },
            { userId: staffUuid, role: 'staff' },
          ];
        }
      }

      // Deduplicate targets by userId
      const seen = new Set<string>();
      targets = targets.filter(t => {
        if (seen.has(t.userId)) return false;
        seen.add(t.userId);
        return true;
      });

      for (const target of targets) {
        try {
          // Standard 6-parameter RPC supported by remote Supabase schema
          const { data: notifId, error: rpcErr } = await this.sb.client.rpc('create_client_notification', {
            p_user_id: target.userId,
            p_title: p.title,
            p_message: p.message,
            p_type: p.type,
            p_appointment_id: p.appointmentId ?? null,
            p_document_request_id: p.documentRequestId ?? null,
          });

          if (!rpcErr) {
            console.log(`[Notifications] Dispatched to ${target.role} (${target.userId}), id: ${notifId}`);
          } else {
            console.warn('[Notifications] RPC error for ' + target.role + ':', rpcErr);
            // Fallback to direct insert with base schema columns if RPC fails
            const { error: insertErr } = await this.sb.client.from('notifications').insert({
              user_id: target.userId,
              title: p.title,
              message: p.message,
              notification_type: p.type,
              related_appointment_id: p.appointmentId ?? null,
              related_document_request_id: p.documentRequestId ?? null,
              is_read: false,
            });
            if (insertErr) {
              console.error('[Notifications] Direct insert fallback error for ' + target.role + ':', insertErr);
            }
          }
        } catch (targetErr) {
          console.error('[Notifications] Unexpected error creating notification for ' + target.userId + ':', targetErr);
        }
      }
    } catch (err) {
      console.error('[Notifications] notifyStaff failed:', err);
    }
  }


  /**
   * Retrieves all notifications for the currently logged in client.
   */
  async listMine(): Promise<{ items: InAppNotification[]; error: string | null }> {
    try {
      await this.clientAuth.ready();
      const acc = this.clientAuth.account();
      if (!acc) return { items: [], error: 'Please sign in to view notifications.' };

      const { data, error } = await this.sb.client
        .from('notifications')
        .select('*')
        .eq('user_id', acc.id)
        .order('created_at', { ascending: false });

      if (error) {
        return { items: [], error: error.message };
      }

      const items = (data || []).map((r) => fromRow(r as NotificationRow));
      this.updateUnreadSignal(items);
      return { items, error: null };
    } catch (err: unknown) {
      return { items: [], error: err instanceof Error ? err.message : 'Failed to fetch notifications.' };
    }
  }

  /**
   * Refreshes the unread count signal for the client.
   */
  async refreshUnreadCount(): Promise<number> {
    try {
      const acc = this.clientAuth.account();
      if (!acc) {
        this.unreadCount.set(0);
        return 0;
      }

      const { count, error } = await this.sb.client
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', acc.id)
        .eq('is_read', false);

      if (!error && count !== null) {
        this.unreadCount.set(count);
        return count;
      }
    } catch {
      // Fallback
    }
    return 0;
  }

  /**
   * Marks a single notification as read.
   */
  async markAsRead(id: number): Promise<string | null> {
    // Optimistic UI update: immediately mark item as read
    this.staffNotifications.update((list) =>
      list.map((item) => (item.id === id ? { ...item, isRead: true } : item))
    );
    const unread = this.staffNotifications().filter((i) => !i.isRead).length;
    this.staffUnreadCount.set(unread);
    this.unreadCount.update((c) => Math.max(0, c - 1));

    try {
      const { error } = await this.sb.client
        .from('notifications')
        .update({ is_read: true })
        .eq('id', id);

      if (!error) {
        return null;
      }
      return error.message;
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Failed to mark as read.';
    }
  }

  /**
   * Marks all notifications of the current user as read.
   */
  async markAllAsRead(): Promise<string | null> {
    try {
      await this.clientAuth.ready();
      const acc = this.clientAuth.account();
      if (!acc) return 'Not authenticated';

      // 1. Try helper RPC
      const { error: rpcErr } = await this.sb.client.rpc('mark_all_notifications_read');
      if (!rpcErr) {
        this.unreadCount.set(0);
        return null;
      }

      // 2. Direct table update fallback
      const { error } = await this.sb.client
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', acc.id)
        .eq('is_read', false);

      if (!error) {
        this.unreadCount.set(0);
        return null;
      }
      return error.message;
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Failed to mark all as read.';
    }
  }

  /**
   * Realtime subscription for client in-app notifications.
   */
  subscribeToMine(callback: () => void): () => void {
    const acc = this.clientAuth.account();
    if (!acc) return () => {};

    const channelId = 'notif-' + acc.id.substring(0, 8) + '-' + Math.random().toString(36).substring(2, 6);
    const channel = this.sb.client
      .channel(channelId)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${acc.id}`,
        },
        () => {
          this.refreshUnreadCount();
          callback();
        }
      )
      .subscribe();

    return () => {
      this.sb.client.removeChannel(channel);
    };
  }

  /**
   * Helper to create in-app notification and trigger Edge Function transactional email.
   * Never throws; guarantees that appointment status updates are preserved even if email fails.
   */
  async dispatchNotificationAndEmail(p: EmailDispatchParams): Promise<EmailDispatchResult> {
    let inAppCreated = false;

    // 1. CREATE IN-APP NOTIFICATION IN SUPABASE
    try {
      const { data, error } = await this.sb.client.rpc('create_client_notification', {
        p_user_id: p.userId,
        p_title: p.notificationTitle,
        p_message: p.notificationMessage,
        p_type: p.eventType,
        p_appointment_id: p.appointmentId ?? null,
        p_document_request_id: p.documentRequestId ?? null,
      });

      if (!error) {
        inAppCreated = true;
      } else {
        // Fallback: direct insert
        const { error: insertErr } = await this.sb.client.from('notifications').insert({
          user_id: p.userId,
          title: p.notificationTitle,
          message: p.notificationMessage,
          notification_type: p.eventType,
          related_appointment_id: p.appointmentId ?? null,
          related_document_request_id: p.documentRequestId ?? null,
          is_read: false,
        });
        if (!insertErr) inAppCreated = true;
      }
    } catch {
      // In-app failure is logged but does not block email
    }

    // 2. DISPATCH EMAIL VIA SUPABASE EDGE FUNCTION
    try {
      const { data, error } = await this.sb.client.functions.invoke('send-email', {
        body: {
          eventType: p.eventType,
          userId: p.userId,
          clientEmail: p.clientEmail,
          clientName: p.clientName,
          referenceNo: p.referenceNo,
          documentType: p.documentType,
          status: p.status,
          previousStatus: p.previousStatus,
          appointmentDate: p.appointmentDate,
          appointmentTime: p.appointmentTime,
          previousDate: p.previousDate,
          previousTime: p.previousTime,
          remarks: p.remarks,
          uniqueEventKey: p.uniqueEventKey,
        },
      });

      if (error) {
        return {
          inAppCreated,
          emailStatus: 'pending',
          message: 'Notification saved. Edge function unreached (queued in database).',
          error: error.message,
        };
      }

      if (data && data.success) {
        return {
          inAppCreated,
          emailStatus: data.status === 'already_sent' ? 'already_sent' : 'accepted',
          providerId: data.providerId,
          message: data.message || 'Email successfully accepted by provider.',
        };
      }

      return {
        inAppCreated,
        emailStatus: data?.status || 'pending',
        message: data?.message || 'Email delivery pending configuration.',
        error: data?.error,
      };
    } catch (err: unknown) {
      return {
        inAppCreated,
        emailStatus: 'pending',
        message: 'Notification saved. Email queued in database.',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private updateUnreadSignal(items: InAppNotification[]): void {
    const unread = items.filter((i) => !i.isRead).length;
    this.unreadCount.set(unread);
  }
}
