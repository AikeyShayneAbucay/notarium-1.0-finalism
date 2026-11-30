import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth';
import { ActivityLogService } from '../core/activity';
import { NotificationsService, InAppNotification, NotificationType } from '../core/notifications';
import { AppointmentsService, Appointment } from '../core/appointments';
import { AppointmentDetailsModalComponent, AppointmentAuditDetails } from '../shared/appointment-modal';
import { initialsOf } from '../core/models';
import { UiIcon } from '../shared/icon';

@Component({
  selector: 'app-topbar',
  imports: [UiIcon, RouterLink, AppointmentDetailsModalComponent],
  template: `
    <header class="tb">
      <div class="tb-crumb">
        <span class="tb-brand">NOTARIX</span>
        <span class="tb-sep">/</span>
        <span class="tb-page">{{ title }}</span>
      </div>

      <div class="tb-right">
        <!-- Notification Center -->
        <div class="tb-notif-wrap" (click)="$event.stopPropagation()">
          <button
            class="tb-bell"
            type="button"
            [class.active]="notifOpen"
            [class.has-unread]="notifs.staffUnreadCount() > 0"
            (click)="toggleNotif()"
            title="Notifications"
            aria-label="View notifications"
          >
            <ui-icon name="bell" size="19" />
            @if (notifs.staffUnreadCount() > 0) {
              <span class="tb-bell-badge">
                {{ notifs.staffUnreadCount() > 99 ? '99+' : notifs.staffUnreadCount() }}
              </span>
            }
          </button>

          <!-- Notification Dropdown Panel -->
          @if (notifOpen) {
            <div class="tb-notif-dropdown" role="region" aria-label="Notifications Panel">
              <div class="tb-notif-head">
                <div class="tb-notif-head-title">
                  <span>Notifications</span>
                  @if (notifs.staffUnreadCount() > 0) {
                    <span class="tb-notif-badge-pill">{{ notifs.staffUnreadCount() }} new</span>
                  }
                </div>
                @if (notifs.staffUnreadCount() > 0) {
                  <button class="tb-btn-mark-all" type="button" (click)="markAllAsRead()">
                    Mark all as read
                  </button>
                }
              </div>

              <div class="tb-notif-list">
                @if (notifs.staffLoading() && notifs.staffNotifications().length === 0) {
                  <div class="tb-notif-loading">
                    <span class="tb-notif-spinner"></span>
                    <span>Loading notifications…</span>
                  </div>
                } @else if (notifs.staffError() && notifs.staffNotifications().length === 0) {
                  <div class="tb-notif-empty">
                    <div class="tb-notif-empty-icon is-error">
                      <ui-icon name="close" size="26" />
                    </div>
                    <b>Unable to load notifications</b>
                    <p>{{ notifs.staffError() }}</p>
                    <button class="tb-btn-retry" type="button" (click)="notifs.loadStaffNotifications()">
                      Retry
                    </button>
                  </div>
                } @else if (notifs.staffNotifications().length === 0) {
                  <div class="tb-notif-empty">
                    <div class="tb-notif-empty-icon">
                      <ui-icon name="bell" size="26" />
                    </div>
                    <b>No notifications yet</b>
                    <p>You're all caught up! New appointment requests and updates will appear here.</p>
                  </div>
                } @else {
                  @for (n of notifs.staffNotifications(); track n.id) {
                    <div
                      class="tb-notif-item"
                      [class.unread]="!n.isRead"
                      (click)="onNotificationClick(n)"
                      role="button"
                      tabindex="0"
                    >
                      <div class="tb-notif-icon-badge" [class]="iconClass(n.notificationType)">
                        <ui-icon [name]="iconName(n.notificationType)" size="15" />
                      </div>

                      <div class="tb-notif-content">
                        <div class="tb-notif-row">
                          <span class="tb-notif-title">{{ n.title }}</span>
                        </div>
                        <div class="tb-notif-msg">{{ n.message }}</div>
                        <div class="tb-notif-time">{{ formatTime(n.createdAt) }}</div>
                      </div>

                      @if (!n.isRead) {
                        <span class="tb-notif-dot" title="Unread"></span>
                      }
                    </div>
                  }
                }
              </div>

              <div class="tb-notif-foot">
                <a routerLink="/appointments" (click)="notifOpen = false">
                  <span>View all appointments</span>
                  <ui-icon name="chev-right" size="13" />
                </a>
              </div>
            </div>
          }
        </div>

        <span class="tb-divider"></span>

        <!-- User Menu -->
        <div class="tb-userwrap" (click)="$event.stopPropagation()">
          <button class="tb-user" type="button" (click)="toggleMenu()">
            <span class="tb-avatar {{ auth.user?.role === 'admin' ? 'is-admin' : 'is-staff' }}">{{ initials() }}</span>
            <span class="tb-who">
              <b>{{ auth.user?.name }}</b>
              <small>{{ auth.user?.role === 'admin' ? 'Admin' : 'Staff' }}</small>
            </span>
            <ui-icon name="chev-down" size="15" />
          </button>

          @if (menu) {
            <div class="tb-menu">
              <div class="tb-menu-head">
                <b>{{ auth.user?.name }}</b>
                <small>{{ auth.user?.email }}</small>
              </div>
              <button type="button" class="tb-menu-logout" (click)="logout()">
                <ui-icon name="logout" size="16" />
                <span>Logout</span>
              </button>
            </div>
          }
        </div>
      </div>
    </header>

    <!-- Global Appointment Details Modal for Notifications -->
    <app-appointment-modal
      [open]="appointmentModalOpen()"
      [appointment]="selectedAppointment()"
      [auditDetails]="selectedAuditDetails()"
      [showGoToManagement]="true"
      (close)="appointmentModalOpen.set(false)"
      (goToManagement)="appointmentModalOpen.set(false)"
    />
  `,
  styles: [
    `
      .tb {
        height: 64px;
        background: #fff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 26px;
        border-bottom: 1px solid #ece8da;
        position: sticky;
        top: 0;
        z-index: 20;
      }
      .tb-crumb { display: flex; align-items: center; gap: 10px; }

      @media (max-width: 1140px) {
        :host(.tb-shifted) .tb { padding-left: 66px; }
      }
      .tb-brand {
        font-size: 12px;
        letter-spacing: 0.24em;
        font-weight: 600;
        color: #9aa0a8;
      }
      .tb-sep { color: #b9bfc7; font-size: 14px; }
      .tb-page {
        font-family: 'Playfair Display', Georgia, serif;
        font-weight: 700;
        font-size: 19px;
        color: #1f3a5f;
      }

      .tb-right { display: flex; align-items: center; gap: 16px; }

      /* Notification Wrap & Bell */
      .tb-notif-wrap { position: relative; }
      .tb-bell {
        position: relative;
        width: 38px;
        height: 38px;
        border: 0;
        background: transparent;
        border-radius: 10px;
        color: #5b6472;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .tb-bell:hover, .tb-bell.active {
        background: #f4f1e9;
        color: #1f3a5f;
      }

      .tb-bell-badge {
        position: absolute;
        top: -3px;
        right: -3px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        background: #b91c1c;
        color: #ffffff;
        font-size: 10.5px;
        font-weight: 700;
        border-radius: 10px;
        display: grid;
        place-items: center;
        border: 2px solid #ffffff;
        box-shadow: 0 2px 4px rgba(185, 28, 28, 0.35);
        animation: badge-pop 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275);
      }

      @keyframes badge-pop {
        0% { transform: scale(0.6); opacity: 0; }
        100% { transform: scale(1); opacity: 1; }
      }

      /* Notification Dropdown Panel */
      .tb-notif-dropdown {
        position: absolute;
        right: 0;
        top: calc(100% + 10px);
        width: 390px;
        max-width: calc(100vw - 32px);
        background: #ffffff;
        border-radius: 14px;
        box-shadow: 0 18px 48px -10px rgba(15, 23, 42, 0.22), 0 0 0 1px rgba(0, 0, 0, 0.05);
        border: 1px solid #ece8da;
        overflow: hidden;
        z-index: 100;
        animation: drop-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        display: flex;
        flex-direction: column;
      }

      @keyframes drop-in {
        from { opacity: 0; transform: translateY(-8px) scale(0.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .tb-notif-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 13px 18px;
        background: #ffffff;
        border-bottom: 1px solid #f1f5f9;
        flex: none;
      }
      .tb-notif-head-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 15px;
        color: #1f3a5f;
      }
      .tb-notif-badge-pill {
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #fde68a;
        font-size: 11px;
        font-weight: 600;
        padding: 2px 7px;
        border-radius: 12px;
      }
      .tb-btn-mark-all {
        background: transparent;
        border: 0;
        color: #12332b;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        padding: 4px 6px;
        border-radius: 6px;
        transition: background 0.15s ease;
      }
      .tb-btn-mark-all:hover {
        background: #f0fdf4;
        text-decoration: underline;
      }

      .tb-notif-list {
        max-height: 380px;
        overflow-y: auto;
        overscroll-behavior: contain;
      }

      .tb-notif-loading {
        padding: 36px 20px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        color: #64748b;
        font-size: 13px;
      }
      .tb-notif-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid #e2e8f0;
        border-top-color: #12332b;
        border-radius: 50%;
        animation: spin 0.7s linear infinite;
      }
      @keyframes spin {
        to { transform: rotate(360deg); }
      }

      .tb-notif-empty {
        padding: 40px 24px;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
      }
      .tb-notif-empty-icon.is-error {
        background: #fef2f2;
        color: #dc2626;
        border-color: #fecaca;
      }
      .tb-btn-retry {
        margin-top: 6px;
        background: #12332b;
        color: #ffffff;
        border: 0;
        padding: 6px 16px;
        border-radius: 8px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .tb-btn-retry:hover {
        background: #0d2720;
      }
      .tb-notif-empty-icon {
        width: 50px;
        height: 50px;
        border-radius: 50%;
        background: #f8fafc;
        border: 1px solid #eef2f6;
        display: grid;
        place-items: center;
        color: #94a3b8;
        margin-bottom: 4px;
      }
      .tb-notif-empty b {
        font-size: 14.5px;
        color: #334155;
      }
      .tb-notif-empty p {
        font-size: 12px;
        color: #94a3b8;
        margin: 0;
        max-width: 250px;
        line-height: 1.4;
      }

      .tb-notif-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px 16px;
        border-bottom: 1px solid #f8fafc;
        cursor: pointer;
        transition: background 0.15s ease;
        position: relative;
        text-align: left;
      }
      .tb-notif-item:hover {
        background: #f8fafc;
      }
      .tb-notif-item.unread {
        background: #fdfbf7;
      }
      .tb-notif-item.unread:hover {
        background: #f7f4ec;
      }

      .tb-notif-icon-badge {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        display: grid;
        place-items: center;
        flex: none;
        margin-top: 1px;
      }
      .ic-request { background: #e0f2fe; color: #0284c7; }
      .ic-approved { background: #ecfdf5; color: #059669; }
      .ic-rejected { background: #fef2f2; color: #dc2626; }
      .ic-rescheduled { background: #fef3c7; color: #d97706; }
      .ic-cancelled { background: #fee2e2; color: #ef4444; }
      .ic-completed { background: #f0fdf4; color: #16a34a; }
      .ic-default { background: #f1f5f9; color: #475569; }

      .tb-notif-content {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .tb-notif-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .tb-notif-title {
        font-size: 13px;
        font-weight: 700;
        color: #0f172a;
        line-height: 1.25;
      }
      .tb-notif-msg {
        font-size: 12px;
        color: #475569;
        line-height: 1.4;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .tb-notif-time {
        font-size: 11px;
        color: #94a3b8;
        font-weight: 500;
        margin-top: 2px;
      }

      .tb-notif-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #c9a544;
        flex: none;
        margin-top: 6px;
        box-shadow: 0 0 0 2px rgba(201, 165, 68, 0.2);
      }

      .tb-notif-foot {
        padding: 10px 16px;
        background: #fafaf9;
        border-top: 1px solid #f1f5f9;
        text-align: center;
        flex: none;
      }
      .tb-notif-foot a {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 12.5px;
        font-weight: 600;
        color: #12332b;
        text-decoration: none;
        transition: color 0.15s ease;
      }
      .tb-notif-foot a:hover {
        color: #17483a;
        text-decoration: underline;
      }

      /* Divider & User Menu */
      .tb-divider { width: 1px; height: 26px; background: #e7e3d8; }

      .tb-userwrap { position: relative; }
      .tb-user {
        display: flex;
        align-items: center;
        gap: 11px;
        background: transparent;
        border: 0;
        padding: 6px 8px;
        border-radius: 12px;
        color: #9aa0a8;
        cursor: pointer;
      }
      .tb-user:hover { background: #f6f4ec; color: #5b6472; }
      .tb-avatar {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        color: #fff;
        font-weight: 700;
        font-size: 12.5px;
        letter-spacing: 0.02em;
        display: grid;
        place-items: center;
      }
      .is-staff { background: #2f6d54; }
      .is-admin { background: #16305a; }
      .tb-who { text-align: left; line-height: 1.15; }
      .tb-who b { display: block; font-size: 14px; font-weight: 600; color: #22303f; }
      .tb-who small { font-size: 12px; color: #8a8f98; }

      .tb-menu {
        position: absolute;
        right: 0;
        top: calc(100% + 8px);
        min-width: 240px;
        background: #fff;
        border-radius: 12px;
        box-shadow: 0 18px 48px -12px rgba(15, 23, 32, 0.35);
        padding: 8px;
        z-index: 50;
      }
      .tb-menu-head { padding: 10px 12px 12px; border-bottom: 1px solid #f0ede3; }
      .tb-menu-head b { display: block; font-size: 14px; color: #22303f; }
      .tb-menu-head small { font-size: 12.5px; color: #8a8f98; }
      .tb-menu-logout {
        margin-top: 6px;
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        border: 0;
        background: transparent;
        border-radius: 9px;
        padding: 10px 12px;
        font-size: 14px;
        color: #3f4954;
        cursor: pointer;
      }
      .tb-menu-logout:hover { background: #f6f3ea; color: #b4483e; }
    `,
  ],
})
export class Topbar implements OnInit, OnDestroy {
  auth = inject(AuthService);
  notifs = inject(NotificationsService);
  private activity = inject(ActivityLogService);
  private router = inject(Router);
  private aptService = inject(AppointmentsService);

  title = '';
  menu = false;
  notifOpen = false;

  // Selected appointment details modal state (opens directly without route change)
  selectedAppointment = signal<Appointment | null>(null);
  selectedAuditDetails = signal<AppointmentAuditDetails | null>(null);
  appointmentModalOpen = signal<boolean>(false);

  private unsubscribeRealtime?: () => void;

  @HostListener('document:click')
  onDocumentClick(): void {
    this.menu = false;
    this.notifOpen = false;
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.menu = false;
    this.notifOpen = false;
  }

  ngOnInit(): void {
    this.readTitle();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.readTitle());

    // 1. Preload notifications immediately in background on page load
    this.notifs.loadStaffNotifications();

    // 2. Initial subscription
    this.unsubscribeRealtime = this.notifs.subscribeToStaff();

    // 3. Guarantee authenticated session and background sync
    this.auth.ensureSupabaseSession().then(() => {
      this.notifs.loadStaffNotifications(true);
      if (this.unsubscribeRealtime) {
        this.unsubscribeRealtime();
      }
      this.unsubscribeRealtime = this.notifs.subscribeToStaff();
    });
  }

  ngOnDestroy(): void {
    if (this.unsubscribeRealtime) {
      this.unsubscribeRealtime();
    }
  }

  toggleNotif(): void {
    this.menu = false;
    this.notifOpen = !this.notifOpen;
    if (this.notifOpen) {
      // Quiet background refresh while already-cached notifications display instantly
      this.notifs.loadStaffNotifications(true);
    }
  }

  toggleMenu(): void {
    this.notifOpen = false;
    this.menu = !this.menu;
  }

  async markAllAsRead(): Promise<void> {
    await this.notifs.markAllStaffAsRead();
  }

  async onNotificationClick(n: InAppNotification): Promise<void> {
    if (!n.isRead) {
      this.notifs.markAsRead(n.id);
    }
    this.notifOpen = false;

    if (n.relatedAppointmentId) {
      try {
        const apt = await this.aptService.getById(n.relatedAppointmentId);
        if (apt) {
          this.selectedAppointment.set(apt);

          // Build audit details from notification metadata or message text
          const audit: AppointmentAuditDetails = {};
          if (n.eventDetails) {
            Object.assign(audit, n.eventDetails);
          }

          if (n.notificationType === 'appointment_approved') {
            audit.approvedBy = audit.approvedBy || n.actorName || (n.message.match(/Staff (.*?) has approved/)?.[1] ?? 'Office Staff');
            audit.approvedByRole = audit.approvedByRole || n.actorRole || 'Staff';
            audit.approvedAt = audit.approvedAt || n.createdAt;
          } else if (n.notificationType === 'appointment_rejected') {
            audit.rejectedBy = audit.rejectedBy || n.actorName || (n.message.match(/Staff (.*?) has rejected/)?.[1] ?? 'Office Staff');
            audit.rejectedByRole = audit.rejectedByRole || n.actorRole || 'Staff';
            audit.rejectedAt = audit.rejectedAt || n.createdAt;
            audit.rejectionReason = audit.rejectionReason || (n.message.match(/Reason:\s*(.*)/)?.[1] ?? apt.remarks);
          } else if (n.notificationType === 'appointment_rescheduled') {
            audit.rescheduledBy = audit.rescheduledBy || n.actorName || (n.message.match(/Staff (.*?) has rescheduled/)?.[1] ?? 'Office Staff');
            audit.rescheduledByRole = audit.rescheduledByRole || n.actorRole || 'Staff';
            audit.rescheduledAt = audit.rescheduledAt || n.createdAt;
            audit.rescheduleReason = audit.rescheduleReason || (n.message.match(/Reason:\s*(.*)/)?.[1] ?? apt.remarks);
            audit.newDate = audit.newDate || apt.appointmentDate;
            audit.newTime = audit.newTime || apt.appointmentTime;
          } else if (n.notificationType === 'appointment_cancelled') {
            audit.cancelledBy = 'Client';
            audit.cancelledAt = audit.cancelledAt || n.createdAt;
            audit.cancellationReason = audit.cancellationReason || (n.message.match(/Reason:\s*(.*)/)?.[1] ?? apt.remarks);
          }

          this.selectedAuditDetails.set(audit);
          this.appointmentModalOpen.set(true);
          return;
        }
      } catch {}
    }

    // Fallback if no appointment linked or couldn't fetch
    this.router.navigate(['/appointments']);
  }

  iconName(type: string): string {
    switch (type) {
      case 'appointment_submitted':
        return 'calendar';
      case 'appointment_approved':
        return 'check';
      case 'appointment_rejected':
        return 'close';
      case 'appointment_rescheduled':
        return 'clock';
      case 'appointment_cancelled':
        return 'calendar-x';
      case 'appointment_completed':
        return 'check-circle';
      default:
        return 'bell';
    }
  }

  iconClass(type: string): string {
    switch (type) {
      case 'appointment_submitted':
        return 'ic-request';
      case 'appointment_approved':
        return 'ic-approved';
      case 'appointment_rejected':
        return 'ic-rejected';
      case 'appointment_rescheduled':
        return 'ic-rescheduled';
      case 'appointment_cancelled':
        return 'ic-cancelled';
      case 'appointment_completed':
        return 'ic-completed';
      default:
        return 'ic-default';
    }
  }

  formatTime(iso: string): string {
    try {
      const date = new Date(iso);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      const diffMins = Math.floor(diffSecs / 60);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffSecs < 60) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) {
        return 'Yesterday at ' + date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      }
      return (
        date.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
        ' · ' +
        date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      );
    } catch {
      return '';
    }
  }

  private readTitle(): void {
    let r = this.router.routerState.root.firstChild;
    let t = '';
    while (r) {
      if (r.snapshot.data?.['title']) t = r.snapshot.data['title'];
      r = r.firstChild;
    }
    this.title = t;
  }

  initials(): string {
    return initialsOf(this.auth.user?.name ?? '');
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
