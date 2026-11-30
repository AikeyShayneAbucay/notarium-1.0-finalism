import { Component, OnInit, OnDestroy, HostListener, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { AppointmentsService, Appointment, AppointmentStatus, APPOINTMENT_STATUSES } from '../../core/appointments';
import { AuthService } from '../../core/auth';
import { NotificationsService, InAppNotification } from '../../core/notifications';
import { UiIcon } from '../../shared/icon';
import { UiModal } from '../../shared/modal';

const STATUS_PILL: Record<AppointmentStatus, string> = {
  Pending: 'apt-pending',
  Approved: 'apt-approved',
  Rejected: 'apt-rejected',
  Rescheduled: 'apt-resched',
  Completed: 'apt-completed',
  Cancelled: 'apt-cancelled',
};

@Component({
  selector: 'app-appointments',
  imports: [FormsModule, UiIcon, UiModal],
  template: `
    <div class="pg">
      <header class="page-head">
        <h1>Appointment Management</h1>
        <p>Review, approve, reschedule, and track client appointment requests.</p>
      </header>

      @if (setupNotice()) {
        <div class="apt-setup">
          <ui-icon name="bell" size="16" />
          <div>
            <b>Supabase Auth setup required.</b>
            {{ setupNotice() }} Appointments will appear once the office staff accounts are
            linked (see <b>docs/APPOINTMENT_SETUP.md</b>, step 3).
          </div>
        </div>
      }

      <!-- Toolbar -->
      <section class="panel apt-bar">
        <label class="apt-search">
          <ui-icon name="search" size="16" />
          <input
            class="apt-search-input"
            name="aptSearch"
            placeholder="Search client name, ref no, email, contact, service, date…"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
          />
          @if (search()) {
            <button class="apt-search-clear" type="button" title="Clear search" (click)="search.set('')">
              <ui-icon name="x" size="13" />
            </button>
          }
        </label>
        <div class="apt-tabs">
          <button class="apt-tab" type="button" [class.on]="filter() === 'All'" (click)="filter.set('All')">
            All <span class="apt-tab-count">{{ rows().length }}</span>
          </button>
          @for (s of statuses; track s) {
            <button class="apt-tab" type="button" [class.on]="filter() === s" (click)="filter.set(s)">
              {{ s }} <span class="apt-tab-count">{{ countByStatus(s) }}</span>
            </button>
          }
        </div>
        <button class="btn btn-light" type="button" (click)="load()" [disabled]="loading()">
          <ui-icon name="check" size="15" /> Refresh
        </button>
      </section>

      @if (pageError()) {
        <div class="apt-error">
          <ui-icon name="close" size="14" /> {{ pageError() }}
        </div>
      }

      <!-- Table -->
      <section class="panel">
        <div class="table-wrap" (scroll)="closeDropdown()">
          <table class="table">
            <thead>
              <tr>
                <th>Reference No.</th>
                <th>Client</th>
                <th>Document Type</th>
                <th>Schedule</th>
                <th>Status</th>
                <th class="th-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="6" class="empty">Loading appointments…</td></tr>
              } @else if (filtered().length === 0) {
                <tr><td colspan="6" class="empty">
                  @if (search()) {
                    No appointments match "{{ search() }}".
                  } @else if (filter() !== 'All') {
                    No {{ filter() }} appointments found.
                  } @else {
                    No appointment requests found.
                  }
                </td></tr>
              } @else {
                @for (a of filtered(); track a.id) {
                  <tr>
                    <td class="doc-no">{{ a.referenceNo }}</td>
                    <td>
                      <div class="cell-strong">{{ a.clientName }}</div>
                      <div class="apt-sub">{{ a.clientEmail }}</div>
                      <div class="apt-sub">{{ a.contactNumber }}</div>
                    </td>
                    <td class="serif-name">{{ a.documentType }}</td>
                    <td>
                      <div>{{ fmtDate(a.appointmentDate) }}</div>
                      <div class="apt-sub">{{ fmtTime(a.appointmentTime) }}</div>
                    </td>
                    <td><span class="status-pill" [class]="pill(a.status)">{{ a.status }}</span></td>
                    <td class="td-actions">
                      <button
                        class="btn-actions-trigger"
                        type="button"
                        [class.active]="activeDropdownId() === a.id"
                        (click)="toggleDropdown(a, $event)"
                        [attr.aria-expanded]="activeDropdownId() === a.id"
                        aria-haspopup="true"
                        title="Appointment actions"
                      >
                        <span>Actions</span>
                        <ui-icon name="chev-down" size="14" [class.rotated]="activeDropdownId() === a.id" />
                      </button>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
        <div class="table-foot">
          <span>{{ filtered().length }} of {{ rows().length }} appointment(s)</span>
        </div>
      </section>

      <!-- Actions Dropdown Menu (Fixed positioned, immune to table clipping) -->
      @if (activeDropdownApt(); as a) {
        <div
          class="apt-actions-dropdown"
          [class.upwards]="dropdownCoords().openUpwards"
          [style.top.px]="dropdownCoords().top"
          [style.right.px]="dropdownCoords().right"
          role="menu"
          aria-label="Appointment Actions"
        >
          <!-- 1. View Details (Eye icon, Neutral styling) -->
          <button class="dropdown-item item-neutral" type="button" role="menuitem" (click)="onAction('details', a)">
            <ui-icon name="eye" size="15" />
            <span>View Details</span>
          </button>

          <!-- Divider before action operations if any are available -->
          @if (canApprove(a) || canComplete(a) || canReject(a) || canReschedule(a)) {
            <div class="dropdown-divider"></div>
          }

          <!-- 2. Approve Appointment (Check icon, Green styling) -->
          @if (canApprove(a)) {
            <button class="dropdown-item item-approve" type="button" role="menuitem" (click)="onAction('approve', a)">
              <ui-icon name="check" size="15" />
              <span>Approve Appointment</span>
            </button>
          }

          <!-- Complete Appointment (Check-circle icon, Green styling for Approved status) -->
          @if (canComplete(a)) {
            <button class="dropdown-item item-approve" type="button" role="menuitem" (click)="onAction('complete', a)">
              <ui-icon name="check-circle" size="15" />
              <span>Complete Appointment</span>
            </button>
          }

          <!-- 3. Reject Appointment (X icon, Red styling) -->
          @if (canReject(a)) {
            <button class="dropdown-item item-reject" type="button" role="menuitem" (click)="onAction('reject', a)">
              <ui-icon name="x" size="15" />
              <span>Reject Appointment</span>
            </button>
          }

          <!-- 4. Reschedule Appointment (Calendar icon, Neutral styling) -->
          @if (canReschedule(a)) {
            <button class="dropdown-item item-neutral" type="button" role="menuitem" (click)="onAction('reschedule', a)">
              <ui-icon name="calendar" size="15" />
              <span>Reschedule Appointment</span>
            </button>
          }

        </div>
      }
    </div>

    <!-- Details modal — NOTARIX branded design matching Records Details -->
    <ui-modal [open]="detailPick !== null" width="650px" footClass="apt-rd-modal-foot" (close)="detailPick = null">
      <ng-template #head>
        <header class="apt-rd-header">
          <svg class="apt-rd-header-swoosh" viewBox="0 0 200 90" fill="none">
            <path d="M10 0 C70 45 130 75 200 45" stroke="#c9a544" stroke-width="1.8" opacity="0.65" />
            <path d="M40 0 C95 32 150 52 200 15" stroke="#c9a544" stroke-width="1.2" opacity="0.4" />
          </svg>
          <div class="apt-rd-header-left">
            <svg class="apt-rd-scales-logo" viewBox="0 0 64 64" fill="none" stroke="#d5ae4f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="32" cy="9" r="1.4" fill="#d5ae4f" stroke="none" />
              <path d="M32 12v36" /><path d="M12 18h40" />
              <path d="M12 18l-7 11M12 18l7 11" /><path d="M2.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M52 18l-7 11M52 18l7 11" /><path d="M42.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M22 52h20" /><path d="M25 48h14" />
            </svg>
            <div class="apt-rd-header-divider"></div>
            <div class="apt-rd-header-titles">
              <h2 class="apt-rd-header-title">Appointment Details</h2>
              <p class="apt-rd-header-sub">View complete information about this appointment.</p>
            </div>
          </div>
          <button type="button" class="apt-rd-header-close" aria-label="Close" (click)="detailPick = null">
            <ui-icon name="close" size="18" />
          </button>
        </header>
      </ng-template>

      @if (detailPick; as a) {
        <!-- Hero section: Reference No + Status badge -->
        <div class="apt-rd-hero">
          <div class="apt-doc-badge-wrap">
            <span class="apt-sparkle sp-1">✦</span>
            <span class="apt-sparkle sp-2">✦</span>
            <span class="apt-sparkle sp-3">✦</span>
            <div class="apt-doc-badge-circle">
              <svg viewBox="0 0 64 64" fill="none" class="apt-doc-badge-art">
                <rect x="8" y="14" width="48" height="42" rx="6" fill="#ffffff" stroke="#17483a" stroke-width="2.6"/>
                <path d="M8 26h48" stroke="#17483a" stroke-width="2.4"/>
                <rect x="20" y="10" width="5" height="10" rx="2.5" fill="#17483a"/>
                <rect x="39" y="10" width="5" height="10" rx="2.5" fill="#17483a"/>
                <circle cx="22" cy="38" r="3.5" fill="#17483a"/>
                <circle cx="32" cy="38" r="3.5" fill="#c9a544"/>
                <circle cx="42" cy="38" r="3.5" fill="#17483a"/>
              </svg>
            </div>
          </div>
          <div class="apt-rd-hero-info">
            <div class="apt-rd-hero-top">
              <span class="apt-rd-hero-refno">{{ a.referenceNo }}</span>
              <span class="apt-rd-status-pill" [class]="aptStatusClass(a.status)">
                <ui-icon [name]="aptStatusIcon(a.status)" size="13" />
                {{ a.status }}
              </span>
            </div>
            <div class="apt-rd-hero-type">{{ a.documentType }}</div>
          </div>
        </div>

        <!-- Info Cards Grid -->
        <div class="apt-rd-cards-grid">
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="user" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Client Name</span>
              <strong class="apt-rd-card-value">{{ a.clientName }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="mail" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Gmail</span>
              <strong class="apt-rd-card-value">{{ a.clientEmail }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="phone" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Contact Number</span>
              <strong class="apt-rd-card-value">{{ a.contactNumber }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="file" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Document Type</span>
              <strong class="apt-rd-card-value">{{ a.documentType }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="calendar" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Appointment Date</span>
              <strong class="apt-rd-card-value">{{ fmtDate(a.appointmentDate) }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="clock" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Appointment Time</span>
              <strong class="apt-rd-card-value">{{ fmtTime(a.appointmentTime) }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="info" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Requested On</span>
              <strong class="apt-rd-card-value">{{ fmtDateTime(a.createdAt) }}</strong>
            </div>
          </div>
          <div class="apt-rd-card">
            <div class="apt-rd-card-icon"><ui-icon name="edit" size="19" /></div>
            <div class="apt-rd-card-content">
              <span class="apt-rd-card-label">Last Update</span>
              <strong class="apt-rd-card-value">{{ fmtDateTime(a.updatedAt) }}</strong>
            </div>
          </div>
          @if (a.purpose) {
            <div class="apt-rd-card apt-rd-card-wide">
              <div class="apt-rd-card-icon"><ui-icon name="file" size="19" /></div>
              <div class="apt-rd-card-content">
                <span class="apt-rd-card-label">Purpose</span>
                <strong class="apt-rd-card-value">{{ a.purpose }}</strong>
              </div>
            </div>
          }
          @if (a.remarks) {
            <div class="apt-rd-card apt-rd-card-wide">
              <div class="apt-rd-card-icon"><ui-icon name="info" size="19" /></div>
              <div class="apt-rd-card-content">
                <span class="apt-rd-card-label">Remarks</span>
                <strong class="apt-rd-card-value">{{ a.remarks }}</strong>
              </div>
            </div>
          }
          @if (relatedNotifDetails(); as ev) {
            @if (ev['approvedBy']) {
              <div class="apt-rd-card apt-rd-card-wide apt-rd-card-audit">
                <div class="apt-rd-card-icon" style="color: #059669"><ui-icon name="check-circle" size="19" /></div>
                <div class="apt-rd-card-content">
                  <span class="apt-rd-card-label">Approved By</span>
                  <strong class="apt-rd-card-value">{{ ev['approvedBy'] }} ({{ ev['approvedByRole'] || 'Staff' }})</strong>
                  @if (ev['approvedAt']) {
                    <span class="apt-rd-card-sub">{{ fmtDateTime(ev['approvedAt']) }}</span>
                  }
                </div>
              </div>
            }
            @if (ev['rejectedBy']) {
              <div class="apt-rd-card apt-rd-card-wide apt-rd-card-audit">
                <div class="apt-rd-card-icon" style="color: #dc2626"><ui-icon name="close" size="19" /></div>
                <div class="apt-rd-card-content">
                  <span class="apt-rd-card-label">Rejected By</span>
                  <strong class="apt-rd-card-value">{{ ev['rejectedBy'] }} ({{ ev['rejectedByRole'] || 'Staff' }})</strong>
                  @if (ev['rejectionReason']) {
                    <div class="apt-rd-audit-row">
                      <b>Reason:</b> {{ ev['rejectionReason'] }}
                    </div>
                  }
                  @if (ev['rejectedAt']) {
                    <span class="apt-rd-card-sub">{{ fmtDateTime(ev['rejectedAt']) }}</span>
                  }
                </div>
              </div>
            }
            @if (ev['rescheduledBy']) {
              <div class="apt-rd-card apt-rd-card-wide apt-rd-card-audit">
                <div class="apt-rd-card-icon" style="color: #2563eb"><ui-icon name="calendar" size="19" /></div>
                <div class="apt-rd-card-content">
                  <span class="apt-rd-card-label">Rescheduled By</span>
                  <strong class="apt-rd-card-value">{{ ev['rescheduledBy'] }} ({{ ev['rescheduledByRole'] || 'Staff' }})</strong>
                  @if (ev['previousDate']) {
                    <div class="apt-rd-audit-row">
                      <b>Previous Schedule:</b> {{ fmtDate(ev['previousDate']) }} at {{ fmtTime(ev['previousTime']) }}
                    </div>
                  }
                  @if (ev['newDate']) {
                    <div class="apt-rd-audit-row">
                      <b>New Schedule:</b> {{ fmtDate(ev['newDate']) }} at {{ fmtTime(ev['newTime']) }}
                    </div>
                  }
                  @if (ev['rescheduledAt']) {
                    <span class="apt-rd-card-sub">{{ fmtDateTime(ev['rescheduledAt']) }}</span>
                  }
                </div>
              </div>
            }
            @if (ev['cancelledBy'] === 'Client' || a.status === 'Cancelled') {
              <div class="apt-rd-card apt-rd-card-wide apt-rd-card-audit">
                <div class="apt-rd-card-icon" style="color: #64748b"><ui-icon name="calendar-x" size="19" /></div>
                <div class="apt-rd-card-content">
                  <span class="apt-rd-card-label">Cancellation Initiated By</span>
                  <strong class="apt-rd-card-value">Client ({{ a.clientName }})</strong>
                  @if (ev['cancellationReason']) {
                    <div class="apt-rd-audit-row">
                      <b>Reason:</b> {{ ev['cancellationReason'] }}
                    </div>
                  }
                  @if (ev['cancelledAt']) {
                    <span class="apt-rd-card-sub">{{ fmtDateTime(ev['cancelledAt']) }}</span>
                  }
                </div>
              </div>
            }
          }
        </div>
        <p class="apt-hint" style="margin-top:16px">Approved appointments do not create a notarization record. Records are created in Notarization Records only after the document is notarized.</p>
      }

      <ng-template #foot>
        <svg class="apt-rd-foot-wave" viewBox="0 0 120 56" fill="none">
          <path d="M0 56 L0 18 Q45 8 75 34 T120 56 Z" fill="#12332b" />
          <path d="M0 18 Q45 8 75 34 T120 56" stroke="#c9a544" stroke-width="1.8" />
        </svg>
        <div class="apt-rd-foot-actions">
          <!-- X icon in header is the only close control -->
        </div>
      </ng-template>
    </ui-modal>

    <!-- Reject modal — NOTARIX branded design -->
    <ui-modal [open]="rejectPick !== null" width="560px" footClass="apt-rd-modal-foot" (close)="rejectPick = null">
      <ng-template #head>
        <header class="apt-rd-header">
          <svg class="apt-rd-header-swoosh" viewBox="0 0 200 90" fill="none">
            <path d="M10 0 C70 45 130 75 200 45" stroke="#c9a544" stroke-width="1.8" opacity="0.65" />
            <path d="M40 0 C95 32 150 52 200 15" stroke="#c9a544" stroke-width="1.2" opacity="0.4" />
          </svg>
          <div class="apt-rd-header-left">
            <svg class="apt-rd-scales-logo" viewBox="0 0 64 64" fill="none" stroke="#d5ae4f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="32" cy="9" r="1.4" fill="#d5ae4f" stroke="none" />
              <path d="M32 12v36" /><path d="M12 18h40" />
              <path d="M12 18l-7 11M12 18l7 11" /><path d="M2.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M52 18l-7 11M52 18l7 11" /><path d="M42.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M22 52h20" /><path d="M25 48h14" />
            </svg>
            <div class="apt-rd-header-divider"></div>
            <div class="apt-rd-header-titles">
              <h2 class="apt-rd-header-title">Reject Appointment</h2>
              <p class="apt-rd-header-sub">Provide a reason for rejecting this appointment.</p>
            </div>
          </div>
          <button type="button" class="apt-rd-header-close" aria-label="Close" (click)="rejectPick = null">
            <ui-icon name="close" size="18" />
          </button>
        </header>
      </ng-template>

      @if (rejectPick; as a) {
        <div class="apt-action-summary-card apt-action-card-danger">
          <div class="apt-action-card-icon">
            <ui-icon name="x" size="20" />
          </div>
          <div class="apt-action-card-body">
            <div class="apt-action-card-ref">{{ a.referenceNo }}</div>
            <div class="apt-action-card-client">{{ a.clientName }} · {{ a.documentType }}</div>
            <div class="apt-action-card-date">{{ fmtDate(a.appointmentDate) }} at {{ fmtTime(a.appointmentTime) }}</div>
          </div>
          <span class="status-pill" [class]="pill(a.status)">{{ a.status }}</span>
        </div>
        <div class="apt-action-divider"></div>
        <div class="apt-action-form-section">
          <label class="apt-action-label">
            <ui-icon name="info" size="14" />
            Rejection Reason <span class="lbl-req">*</span>
          </label>
          <textarea class="apt-action-textarea" name="rejectRemarks" rows="4" maxlength="300"
            [(ngModel)]="rejectRemarks"
            placeholder="Explain why this appointment is being rejected. The client will see this message in their portal."></textarea>
          <div class="apt-action-hint">The client will be notified with your reason. Required field.</div>
        </div>
        @if (actionError()) {
          <div class="apt-action-error"><ui-icon name="close" size="14" /> {{ actionError() }}</div>
        }
      }

      <ng-template #foot>
        <svg class="apt-rd-foot-wave" viewBox="0 0 120 56" fill="none">
          <path d="M0 56 L0 18 Q45 8 75 34 T120 56 Z" fill="#12332b" />
          <path d="M0 18 Q45 8 75 34 T120 56" stroke="#c9a544" stroke-width="1.8" />
        </svg>
        <div class="apt-rd-foot-actions">
          <button class="apt-rd-btn-cancel" type="button" (click)="rejectPick = null">Cancel</button>
          <button class="apt-rd-btn-danger" type="button" [disabled]="acting" (click)="confirmReject()">
            <ui-icon name="x" size="15" />
            @if (acting) { Rejecting… } @else { Reject Appointment }
          </button>
        </div>
      </ng-template>
    </ui-modal>

    <!-- Reschedule modal — NOTARIX branded design -->
    <ui-modal [open]="reschedPick !== null" width="560px" footClass="apt-rd-modal-foot" (close)="reschedPick = null">
      <ng-template #head>
        <header class="apt-rd-header">
          <svg class="apt-rd-header-swoosh" viewBox="0 0 200 90" fill="none">
            <path d="M10 0 C70 45 130 75 200 45" stroke="#c9a544" stroke-width="1.8" opacity="0.65" />
            <path d="M40 0 C95 32 150 52 200 15" stroke="#c9a544" stroke-width="1.2" opacity="0.4" />
          </svg>
          <div class="apt-rd-header-left">
            <svg class="apt-rd-scales-logo" viewBox="0 0 64 64" fill="none" stroke="#d5ae4f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="32" cy="9" r="1.4" fill="#d5ae4f" stroke="none" />
              <path d="M32 12v36" /><path d="M12 18h40" />
              <path d="M12 18l-7 11M12 18l7 11" /><path d="M2.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M52 18l-7 11M52 18l7 11" /><path d="M42.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M22 52h20" /><path d="M25 48h14" />
            </svg>
            <div class="apt-rd-header-divider"></div>
            <div class="apt-rd-header-titles">
              <h2 class="apt-rd-header-title">Reschedule Appointment</h2>
              <p class="apt-rd-header-sub">Set a new date and time for this appointment.</p>
            </div>
          </div>
          <button type="button" class="apt-rd-header-close" aria-label="Close" (click)="reschedPick = null">
            <ui-icon name="close" size="18" />
          </button>
        </header>
      </ng-template>

      @if (reschedPick; as a) {
        <div class="apt-action-summary-card apt-action-card-neutral">
          <div class="apt-action-card-icon apt-action-card-icon-blue">
            <ui-icon name="calendar" size="20" />
          </div>
          <div class="apt-action-card-body">
            <div class="apt-action-card-ref">{{ a.referenceNo }}</div>
            <div class="apt-action-card-client">{{ a.clientName }} · {{ a.documentType }}</div>
            <div class="apt-action-card-date">Current: {{ fmtDate(a.appointmentDate) }} at {{ fmtTime(a.appointmentTime) }}</div>
          </div>
          <span class="status-pill" [class]="pill(a.status)">{{ a.status }}</span>
        </div>
        <div class="apt-action-divider"></div>
        <div class="apt-action-form-section">
          <div class="apt-resched-cards-grid">
            <div class="apt-rd-card">
              <div class="apt-rd-card-icon"><ui-icon name="calendar" size="19" /></div>
              <div class="apt-rd-card-content" style="flex:1;min-width:0">
                <label class="apt-action-label" style="margin-bottom:6px">New Date <span class="lbl-req">*</span></label>
                <input class="apt-action-input" type="date" name="reschedDate" [(ngModel)]="reschedDate" [min]="minDate" />
              </div>
            </div>
            <div class="apt-rd-card">
              <div class="apt-rd-card-icon"><ui-icon name="clock" size="19" /></div>
              <div class="apt-rd-card-content" style="flex:1;min-width:0">
                <label class="apt-action-label" style="margin-bottom:6px">New Time <span class="lbl-req">*</span></label>
                <select class="apt-action-input" name="reschedTime" [(ngModel)]="reschedTime">
                  <option value="" disabled>Select time…</option>
                  @for (s of slots; track s.value) {
                    <option [value]="s.value">{{ s.label }}</option>
                  }
                </select>
              </div>
            </div>
          </div>
          <label class="apt-action-label" style="margin-top:14px">
            <ui-icon name="info" size="14" />
            Remarks for Client
          </label>
          <textarea class="apt-action-textarea" name="reschedRemarks" rows="3" maxlength="300"
            [(ngModel)]="reschedRemarks"
            placeholder="Optional note for the client about the new schedule"></textarea>
          <div class="apt-action-hint">Office is closed on Sundays. New date must be in the future.</div>
        </div>
        @if (actionError()) {
          <div class="apt-action-error"><ui-icon name="close" size="14" /> {{ actionError() }}</div>
        }
      }

      <ng-template #foot>
        <svg class="apt-rd-foot-wave" viewBox="0 0 120 56" fill="none">
          <path d="M0 56 L0 18 Q45 8 75 34 T120 56 Z" fill="#12332b" />
          <path d="M0 18 Q45 8 75 34 T120 56" stroke="#c9a544" stroke-width="1.8" />
        </svg>
        <div class="apt-rd-foot-actions">
          <button class="apt-rd-btn-cancel" type="button" (click)="reschedPick = null">Cancel</button>
          <button class="apt-rd-btn-primary" type="button" [disabled]="acting" (click)="confirmReschedule()">
            <ui-icon name="calendar" size="15" />
            @if (acting) { Rescheduling… } @else { Save Changes }
          </button>
        </div>
      </ng-template>
    </ui-modal>



    @if (toast()) {
      <div class="toast"><ui-icon name="check" size="16" /> {{ toast() }}</div>
    }
  `,
  styles: [
    `
      .apt-setup {
        margin: -12px 0 20px;
        display: flex;
        gap: 10px;
        align-items: flex-start;
        background: var(--status-pending-bg);
        border: 1px solid var(--status-pending-border);
        color: var(--status-pending-text);
        border-radius: var(--radius-sm);
        padding: 12px 16px;
        font-size: 13px;
        line-height: 1.55;
      }
      .apt-setup .app-icon { flex: none; margin-top: 2px; }

      .apt-bar {
        display: flex;
        gap: 14px;
        align-items: center;
        padding: 14px 18px;
        margin-bottom: 20px;
        flex-wrap: wrap;
      }
      .apt-search {
        display: flex;
        align-items: center;
        gap: 8px;
        background: #f8fafc;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        padding: 0 12px;
        height: 40px;
        min-width: 260px;
        flex: 1;
      }
      .apt-search .app-icon { color: var(--muted); }
      .apt-search-clear {
        background: none;
        border: none;
        cursor: pointer;
        padding: 4px;
        color: var(--muted);
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: var(--radius-full);
        transition: color 0.15s ease, background 0.15s ease;
      }
      .apt-search-clear:hover {
        color: var(--red);
        background: rgba(220, 38, 38, 0.08);
      }
      .apt-search-input {
        flex: 1;
        min-width: 0;
        border: 0;
        outline: 0;
        background: transparent;
        font-family: inherit;
        font-size: 13.5px;
        color: var(--ink);
      }

      .apt-tabs {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
      }
      .apt-tab {
        border: 1px solid var(--border);
        background: #fff;
        color: var(--body-c);
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        padding: 7px 12px;
        border-radius: var(--radius-full);
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.15s ease;
      }
      .apt-tab:hover { border-color: var(--border-strong); color: var(--navy); }
      .apt-tab.on { background: var(--green-900); border-color: var(--green-900); color: #fff; }
      .apt-tab-count {
        background: rgba(15, 23, 42, 0.07);
        border-radius: var(--radius-full);
        padding: 1px 7px;
        font-size: 11px;
        font-weight: 700;
      }
      .apt-tab.on .apt-tab-count { background: rgba(255, 255, 255, 0.2); }

      .apt-error {
        margin: -8px 0 18px;
        display: flex;
        align-items: center;
        gap: 8px;
        background: var(--red-surface);
        border: 1px solid var(--red-border);
        color: var(--red);
        border-radius: var(--radius-sm);
        padding: 10px 16px;
        font-size: 13px;
        font-weight: 500;
      }

      .apt-sub { color: var(--muted); font-size: 12px; margin-top: 1px; }
      .th-actions { width: 125px; text-align: center; }
      .td-actions { text-align: center; }

      .btn-actions-trigger {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        background: #ffffff;
        border: 1px solid var(--border);
        border-radius: var(--radius-sm);
        padding: 6px 14px;
        font-family: inherit;
        font-size: 12.5px;
        font-weight: 600;
        color: var(--ink);
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
      }
      .btn-actions-trigger:hover {
        background: #f8fafc;
        border-color: var(--border-strong);
        color: var(--navy);
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.06);
      }
      .btn-actions-trigger.active {
        background: #f1f5f9;
        border-color: var(--green-900);
        color: var(--green-900);
        box-shadow: 0 0 0 2px rgba(23, 72, 58, 0.12);
      }
      .btn-actions-trigger .app-icon {
        color: var(--muted);
        transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), color 0.15s ease;
      }
      .btn-actions-trigger:hover .app-icon,
      .btn-actions-trigger.active .app-icon {
        color: var(--green-900);
      }
      .btn-actions-trigger .app-icon.rotated {
        transform: rotate(180deg);
      }

      /* Actions Dropdown Menu (Fixed positioned, immune to table clipping) */
      .apt-actions-dropdown {
        position: fixed;
        z-index: 1000;
        width: 215px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.14), 0 8px 10px -6px rgba(15, 23, 42, 0.08);
        padding: 5px;
        display: flex;
        flex-direction: column;
        animation: apt-dropdown-fade 0.12s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .apt-actions-dropdown.upwards {
        transform: translateY(-100%);
      }
      @keyframes apt-dropdown-fade {
        from {
          opacity: 0;
          transform: translateY(-3px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .apt-actions-dropdown.upwards {
        animation: apt-dropdown-fade-up 0.12s cubic-bezier(0.16, 1, 0.3, 1);
      }
      @keyframes apt-dropdown-fade-up {
        from {
          opacity: 0;
          transform: translateY(calc(-100% + 3px));
        }
        to {
          opacity: 1;
          transform: translateY(-100%);
        }
      }

      .dropdown-item {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        padding: 8px 12px;
        font-family: inherit;
        font-size: 13px;
        font-weight: 500;
        text-align: left;
        border: 0;
        background: transparent;
        border-radius: 6px;
        cursor: pointer;
        transition: background 0.15s ease, color 0.15s ease;
      }

      /* Neutral: View Details & Reschedule */
      .dropdown-item.item-neutral {
        color: #334155;
      }
      .dropdown-item.item-neutral .app-icon {
        color: #64748b;
        transition: color 0.15s ease;
      }
      .dropdown-item.item-neutral:hover {
        background: #f8fafc;
        color: #0f172a;
      }
      .dropdown-item.item-neutral:hover .app-icon {
        color: #0f172a;
      }

      /* Green: Approve Appointment & Complete Appointment */
      .dropdown-item.item-approve {
        color: #065f46;
      }
      .dropdown-item.item-approve .app-icon {
        color: #059669;
        transition: color 0.15s ease;
      }
      .dropdown-item.item-approve:hover {
        background: #ecfdf5;
        color: #047857;
      }
      .dropdown-item.item-approve:hover .app-icon {
        color: #047857;
      }

      /* Red: Reject Appointment */
      .dropdown-item.item-reject {
        color: #991b1b;
      }
      .dropdown-item.item-reject .app-icon {
        color: #dc2626;
        transition: color 0.15s ease;
      }
      .dropdown-item.item-reject:hover {
        background: #fef2f2;
        color: #b91c1c;
      }
      .dropdown-item.item-reject:hover .app-icon {
        color: #b91c1c;
      }



      .dropdown-divider {
        height: 1px;
        background: #f1f5f9;
        margin: 4px 6px;
      }

      /* appointment status pills */
      .status-pill.apt-pending   { background: var(--status-pending-bg); color: var(--status-pending-text); border: 1px solid var(--status-pending-border); }
      .status-pill.apt-pending::before { background: #d97706; }
      .status-pill.apt-approved  { background: var(--status-done-bg); color: var(--status-done-text); border: 1px solid var(--status-done-border); }
      .status-pill.apt-approved::before { background: #059669; }
      .status-pill.apt-rejected  { background: var(--red-surface); color: var(--red); border: 1px solid var(--red-border); }
      .status-pill.apt-rejected::before { background: #dc2626; }
      .status-pill.apt-resched   { background: var(--status-office-bg); color: var(--status-office-text); border: 1px solid var(--status-office-border); }
      .status-pill.apt-resched::before { background: #2563eb; }
      .status-pill.apt-completed { background: var(--green-surface); color: var(--green-800); border: 1px solid var(--green-border); }
      .status-pill.apt-completed::before { background: #1f5d4a; }
      .status-pill.apt-cancelled { background: #f1f5f9; color: var(--muted); border: 1px solid var(--border-strong); }
      .status-pill.apt-cancelled::before { background: #64748b; }

      .apt-detail { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 14px 22px; }
      .apt-detail div { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
      .apt-detail dt { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--subtle); }
      .apt-detail dd { margin: 0; font-size: 13.5px; color: var(--ink); overflow-wrap: anywhere; }
      .apt-wide { grid-column: 1 / -1; }

      .apt-hint {
        margin: 18px 0 0;
        font-size: 12.5px;
        color: var(--muted);
        background: var(--gold-surface);
        border: 1px dashed var(--gold-border);
        border-radius: var(--radius-sm);
        padding: 10px 14px;
      }

      .apt-modal-text { margin: 2px 0 0; font-size: 14px; color: #334155; line-height: 1.6; }
      .apt-resched-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 14px; }

      .toast {
        position: fixed;
        bottom: 28px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 90;
        display: flex;
        align-items: center;
        gap: 8px;
        background: var(--green-900);
        color: #fff;
        border-radius: var(--radius-full);
        padding: 12px 22px;
        font-size: 13.5px;
        font-weight: 600;
        box-shadow: var(--shadow-modal);
        animation: apt-toast-in 0.25s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .toast .app-icon { color: #d5ae4f; }
      @keyframes apt-toast-in {
        from { opacity: 0; transform: translate(-50%, 10px); }
        to { opacity: 1; transform: translate(-50%, 0); }
      }

      @media (max-width: 640px) {
        .apt-detail { grid-template-columns: 1fr; }
        .apt-resched-grid { grid-template-columns: 1fr; }
        .apt-search { min-width: 100%; }
      }

      /* ══════════════════════════════════════════════════════
         NOTARIX Branded Modal Design — Appointments
         (matches Notarization Records Details modal)
         ══════════════════════════════════════════════════════ */

      /* Modal header — dark green branded */
      .apt-rd-header {
        position: relative;
        background: linear-gradient(135deg, #10382c 0%, #0d2e24 100%);
        padding: 16px 22px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 2px solid rgba(201, 165, 68, 0.4);
        overflow: hidden;
      }
      .apt-rd-header-swoosh {
        position: absolute;
        right: 46px;
        top: -6px;
        width: 190px;
        height: 85px;
        pointer-events: none;
      }
      .apt-rd-header-left {
        display: flex;
        align-items: center;
        position: relative;
        z-index: 2;
      }
      .apt-rd-scales-logo {
        width: 44px;
        height: 44px;
        flex: none;
      }
      .apt-rd-header-divider {
        width: 1px;
        height: 36px;
        background: rgba(213, 174, 79, 0.4);
        margin: 0 14px;
      }
      .apt-rd-header-titles {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .apt-rd-header-title {
        color: #ffffff;
        font-family: 'Playfair Display', Georgia, serif;
        font-size: 19px;
        font-weight: 700;
        margin: 0;
        letter-spacing: -0.01em;
      }
      .apt-rd-header-sub {
        color: rgba(255, 255, 255, 0.80);
        font-size: 12px;
        margin: 0;
      }
      .apt-rd-header-close {
        position: relative;
        z-index: 2;
        background: transparent;
        border: 0;
        color: #ffffff;
        width: 32px;
        height: 32px;
        border-radius: 6px;
        display: grid;
        place-items: center;
        cursor: pointer;
        transition: background 0.15s ease, transform 0.15s ease;
      }
      .apt-rd-header-close:hover {
        background: rgba(255, 255, 255, 0.15);
        transform: scale(1.05);
      }

      /* Hero section */
      .apt-rd-hero {
        display: flex;
        align-items: center;
        gap: 20px;
        padding: 4px 6px 18px;
        border-bottom: 1px solid #f1f5f9;
      }
      .apt-doc-badge-wrap {
        position: relative;
        width: 82px;
        height: 82px;
        display: grid;
        place-items: center;
        flex: none;
      }
      .apt-doc-badge-circle {
        width: 74px;
        height: 74px;
        border-radius: 50%;
        background: linear-gradient(135deg, #e3f2ec 0%, #edf7f3 100%);
        border: 1px solid rgba(23, 72, 58, 0.12);
        display: grid;
        place-items: center;
      }
      .apt-doc-badge-art {
        width: 50px;
        height: 50px;
      }
      .apt-sparkle {
        position: absolute;
        pointer-events: none;
      }
      .apt-sparkle.sp-1 { top: 2px; right: 2px; font-size: 12px; color: #c9a544; }
      .apt-sparkle.sp-2 { bottom: 4px; left: -2px; font-size: 14px; color: #17483a; opacity: 0.85; }
      .apt-sparkle.sp-3 { top: 10px; left: 2px; font-size: 10px; color: #c9a544; }

      .apt-rd-hero-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .apt-rd-hero-top {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .apt-rd-hero-refno {
        /* Inter instead of Playfair for reference numbers — crisp, scannable */
        font-family: var(--font-body);
        font-size: 23px;
        font-weight: 800;
        color: #0f172a;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
      }
      .apt-rd-hero-type {
        font-size: 14px;
        color: #64748b;
        font-weight: 500;
      }

      /* Status pill on hero */
      .apt-rd-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 11px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.01em;
      }
      .apt-rd-status-pill.apt-sp-pending   { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
      .apt-rd-status-pill.apt-sp-approved  { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .apt-rd-status-pill.apt-sp-rejected  { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      .apt-rd-status-pill.apt-sp-resched   { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; }
      .apt-rd-status-pill.apt-sp-completed { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
      .apt-rd-status-pill.apt-sp-cancelled { background: #f1f5f9; color: #64748b; border: 1px solid #cbd5e1; }

      /* Info cards grid */
      .apt-rd-cards-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-top: 18px;
      }
      .apt-rd-card {
        background: #f8fafc;
        border: 1px solid #eef2f6;
        border-radius: 12px;
        padding: 12px 16px;
        display: flex;
        align-items: center;
        gap: 14px;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      .apt-rd-card:hover {
        background: #fdfefe;
        border-color: #cbd5e1;
      }
      .apt-rd-card-wide { grid-column: 1 / -1; }
      .apt-rd-card-audit {
        background: #fdfbf7;
        border: 1px solid #ebd9ab;
      }
      .apt-rd-card-sub {
        font-size: 11px;
        color: #64748b;
        margin-top: 2px;
        font-variant-numeric: tabular-nums;
      }
      .apt-rd-audit-row {
        font-size: 12.5px;
        color: #334155;
        margin-top: 3px;
        line-height: 1.45;
      }
      .apt-rd-card-icon {
        width: 32px;
        height: 32px;
        display: grid;
        place-items: center;
        color: #1e293b;
        flex: none;
      }
      .apt-rd-card-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .apt-rd-card-label {
        font-size: 11.5px;
        color: #64748b;
        font-weight: 500;
      }
      .apt-rd-card-value {
        font-size: 14px;
        color: #0f172a;
        font-weight: 700;
        word-break: break-word;
        /* Tabular-nums for dates, times, contact numbers, reference numbers */
        font-variant-numeric: tabular-nums;
      }

      /* Modal footer */
      .apt-rd-modal-foot {
        background: #ffffff !important;
        border-top: 1px solid #f1f5f9;
        padding: 16px 24px;
        position: relative;
        overflow: hidden;
      }
      .apt-rd-foot-wave {
        border-bottom-left-radius: 12px;
        position: absolute;
        left: 0;
        bottom: 0;
        width: 105px;
        height: 52px;
        pointer-events: none;
      }
      .apt-rd-foot-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
        width: 100%;
        position: relative;
        z-index: 2;
      }

      /* Footer buttons */
      .apt-rd-btn-cancel {
        background: #ffffff;
        border: 1.5px solid #d1d5db;
        color: #475569;
        border-radius: 10px;
        padding: 10px 22px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        transition: all 0.15s ease;
      }
      .apt-rd-btn-cancel:hover {
        background: #f8fafc;
        border-color: #9ca3af;
        color: #1e293b;
      }
      .apt-rd-btn-primary {
        background: #12332b;
        color: #ffffff;
        border: 0;
        border-radius: 10px;
        padding: 10px 22px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        transition: all 0.15s ease;
        box-shadow: 0 2px 6px rgba(18, 51, 43, 0.25);
      }
      .apt-rd-btn-primary:hover {
        background: #0d2720;
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(18, 51, 43, 0.35);
      }
      .apt-rd-btn-primary:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }
      .apt-rd-btn-danger {
        background: #b91c1c;
        color: #ffffff;
        border: 0;
        border-radius: 10px;
        padding: 10px 20px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        transition: all 0.15s ease;
        box-shadow: 0 2px 4px rgba(185, 28, 28, 0.2);
      }
      .apt-rd-btn-danger:hover {
        background: #991b1b;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(185, 28, 28, 0.28);
      }
      .apt-rd-btn-danger:disabled { opacity: 0.6; cursor: not-allowed; transform: none; }

      /* Action confirmation card (Reject / Reschedule) */
      .apt-action-summary-card {
        display: flex;
        align-items: center;
        gap: 14px;
        background: #f8fafc;
        border: 1px solid #eef2f6;
        border-radius: 12px;
        padding: 14px 16px;
        margin-bottom: 4px;
      }
      .apt-action-card-danger {
        background: #fff5f5;
        border-color: #fecaca;
      }
      .apt-action-card-neutral {
        background: #f0f9ff;
        border-color: #bfdbfe;
      }
      .apt-action-card-icon {
        width: 40px;
        height: 40px;
        border-radius: 10px;
        background: #fca5a5;
        color: #991b1b;
        display: grid;
        place-items: center;
        flex: none;
      }
      .apt-action-card-icon-blue {
        background: #bfdbfe;
        color: #1e40af;
      }
      .apt-action-card-body {
        flex: 1;
        min-width: 0;
      }
      .apt-action-card-ref {
        /* Inter for reference numbers in confirmation cards */
        font-family: var(--font-body);
        font-size: 14px;
        font-weight: 700;
        color: #0f172a;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
      }
      .apt-action-card-client {
        font-size: 12.5px;
        color: #334155;
        margin-top: 1px;
      }
      .apt-action-card-date {
        font-size: 12px;
        color: #64748b;
        margin-top: 1px;
        font-variant-numeric: tabular-nums;
      }

      .apt-action-divider {
        height: 1px;
        background: #f1f5f9;
        margin: 14px 0;
      }
      .apt-action-form-section { display: flex; flex-direction: column; gap: 0; }
      .apt-action-label {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12.5px;
        font-weight: 600;
        color: #374151;
        margin-bottom: 8px;
      }
      .apt-action-textarea {
        width: 100%;
        box-sizing: border-box;
        border: 1px solid #d8e0e9;
        border-radius: 10px;
        background: #ffffff;
        font-family: inherit;
        font-size: 13.5px;
        color: #0f172a;
        padding: 10px 14px;
        resize: vertical;
        transition: all 0.15s ease;
        line-height: 1.6;
      }
      .apt-action-textarea:focus {
        border-color: #12332b;
        outline: none;
        box-shadow: 0 0 0 3px rgba(18, 51, 43, 0.12);
      }
      .apt-action-input {
        width: 100%;
        box-sizing: border-box;
        height: 40px;
        border: 1px solid #d8e0e9;
        border-radius: 8px;
        background: #ffffff;
        font-family: inherit;
        font-size: 13.5px;
        color: #0f172a;
        padding: 0 12px;
        transition: all 0.15s ease;
        font-variant-numeric: tabular-nums;
      }
      select.apt-action-input { padding-right: 28px; }
      .apt-action-input:focus {
        border-color: #12332b;
        outline: none;
        box-shadow: 0 0 0 3px rgba(18, 51, 43, 0.12);
      }
      .apt-action-hint {
        font-size: 11.5px;
        color: #94a3b8;
        margin-top: 6px;
      }
      .apt-action-error {
        margin-top: 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        background: #fef2f2;
        border: 1px solid #fecaca;
        color: #991b1b;
        border-radius: 8px;
        padding: 10px 14px;
        font-size: 13px;
        font-weight: 500;
      }

      /* Reschedule: two side-by-side cards with embedded inputs */
      .apt-resched-cards-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }

      /* Responsive */
      @media (max-width: 640px) {
        .apt-rd-cards-grid { grid-template-columns: 1fr; }
        .apt-resched-cards-grid { grid-template-columns: 1fr; }
        .apt-rd-hero-refno { font-size: 19px; }
        .apt-rd-header-title { font-size: 16px; }
        .apt-rd-scales-logo { width: 36px; height: 36px; }
        .apt-rd-foot-actions { flex-direction: column-reverse; gap: 8px; }
        .apt-rd-btn-cancel, .apt-rd-btn-primary, .apt-rd-btn-danger {
          width: 100%;
          justify-content: center;
        }
        .apt-action-summary-card { flex-wrap: wrap; }
      }
    `,
  ],
})
export class AppointmentsPage implements OnInit {
  auth = inject(AuthService);

  // Actions dropdown state
  activeDropdownId = signal<number | null>(null);
  activeDropdownApt = signal<Appointment | null>(null);
  dropdownCoords = signal<{ top: number; right: number; openUpwards: boolean }>({ top: 0, right: 0, openUpwards: false });

  toggleDropdown(a: Appointment, event: MouseEvent): void {
    event.stopPropagation();
    if (this.activeDropdownId() === a.id) {
      this.closeDropdown();
      return;
    }

    const trigger = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const estimatedMenuHeight = 230;
    const spaceBelow = window.innerHeight - trigger.bottom;
    const openUpwards = spaceBelow < estimatedMenuHeight && trigger.top > estimatedMenuHeight;

    const top = openUpwards ? (trigger.top - 6) : (trigger.bottom + 6);
    let right = window.innerWidth - trigger.right;
    if (right < 8) right = 8;

    this.dropdownCoords.set({ top, right, openUpwards });
    this.activeDropdownApt.set(a);
    this.activeDropdownId.set(a.id);
  }

  closeDropdown(): void {
    this.activeDropdownId.set(null);
    this.activeDropdownApt.set(null);
  }

  onAction(type: 'details' | 'approve' | 'complete' | 'reject' | 'reschedule' | 'cancel', a: Appointment): void {
    this.closeDropdown();
    switch (type) {
      case 'details':
        this.pickDetails(a);
        break;
      case 'approve':
        this.approve(a);
        break;
      case 'complete':
        this.pickComplete(a);
        break;
      case 'reject':
        this.pickReject(a);
        break;
      case 'reschedule':
        this.pickReschedule(a);
        break;
      case 'cancel':
        this.pickCancel(a);
        break;
    }
  }

  canApprove(a: Appointment): boolean {
    return a.status === 'Pending' || a.status === 'Rescheduled';
  }

  canComplete(a: Appointment): boolean {
    return a.status === 'Approved';
  }

  canReject(a: Appointment): boolean {
    return a.status === 'Pending';
  }

  canReschedule(a: Appointment): boolean {
    return a.status === 'Pending' || a.status === 'Approved';
  }

  canCancel(a: Appointment): boolean {
    return a.status === 'Pending' || a.status === 'Approved' || a.status === 'Rescheduled';
  }

  @HostListener('document:click', ['$event'])
  onDocClick(e: MouseEvent): void {
    const target = e.target as HTMLElement | null;
    if (target?.closest('.apt-actions-dropdown') || target?.closest('.btn-actions-trigger')) {
      return;
    }
    this.closeDropdown();
  }

  @HostListener('document:keydown.escape')
  onDocEscape(): void {
    this.closeDropdown();
  }

  @HostListener('window:scroll')
  @HostListener('window:resize')
  onViewportChange(): void {
    if (this.activeDropdownId() !== null) {
      this.closeDropdown();
    }
  }
  private api = inject(AppointmentsService);
  private route = inject(ActivatedRoute);

  rows = signal<Appointment[]>([]);
  loading = signal(true);
  setupNotice = signal('');

  search = signal('');
  filter = signal<'All' | AppointmentStatus>('All');
  readonly statuses = APPOINTMENT_STATUSES;

  pageError = signal('');
  actionError = signal('');
  acting = false;

  private notifsService = inject(NotificationsService);

  detailPick: Appointment | null = null;
  relatedNotifDetails = signal<Record<string, any> | null>(null);

  rejectPick: Appointment | null = null;
  rejectRemarks = '';

  reschedPick: Appointment | null = null;
  reschedDate = '';
  reschedTime = '';
  reschedRemarks = '';
  minDate = tomorrowIso();

  cancelPick: Appointment | null = null;
  cancelRemarks = '';

  toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  private async checkQueryParamSelection(rows: Appointment[]): Promise<void> {
    const qId = this.route.snapshot.queryParams['id'];
    if (!qId || rows.length === 0) return;
    const found = rows.find((r) => r.id === Number(qId) || r.referenceNo === qId);
    if (found) {
      this.detailPick = found;
      await this.loadAuditForAppointment(found.id);
    }
  }

  async loadAuditForAppointment(appointmentId: number): Promise<void> {
    this.relatedNotifDetails.set(null);
    try {
      // Find latest notification for this appointment in staffNotifications
      const notifsList = this.notifsService.staffNotifications();
      const cached = notifsList.find(
        (n: InAppNotification) => n.relatedAppointmentId === appointmentId && n.eventDetails
      );
      if (cached && cached.eventDetails) {
        this.relatedNotifDetails.set(cached.eventDetails);
        return;
      }

      // Query from notifications table if not cached
      const { data } = await (this.api as any).sb.client
        .from('notifications')
        .select('event_details')
        .eq('related_appointment_id', appointmentId)
        .not('event_details', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (data && data.event_details) {
        this.relatedNotifDetails.set(data.event_details);
      }
    } catch {}
  }

  readonly slots = buildSlots();

  private unsubscribeRealtime?: () => void;

    ngOnInit(): void {
    this.load();
    // Live synchronization: newly submitted client appointments automatically appear
    this.unsubscribeRealtime = this.api.subscribeToChanges(() => {
      this.loadSilent();
    });
    this.route.queryParams.subscribe((params) => {
      const qId = params['id'];
      if (qId && this.rows().length > 0) {
        this.checkQueryParamSelection(this.rows());
      }
    });
  }

  ngOnDestroy(): void {
    if (this.unsubscribeRealtime) {
      this.unsubscribeRealtime();
    }
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.pageError.set('');
    try {
      const { rows, error } = await this.api.all();
      if (error) {
        this.pageError.set(
          error.includes('schema') || error.includes('relation')
            ? 'The appointments table is not created yet. Run the migration in supabase/migrations/20261118000000_create_appointments.sql first.'
            : error,
        );
      } else {
        this.rows.set(rows);
        this.checkQueryParamSelection(rows);
      }

      const hasAuth = await this.api.ensureStaffSession();
      // If RPC fallback is available, staff management works seamlessly
      this.setupNotice.set('');
    } catch (err: unknown) {
      this.pageError.set(err instanceof Error ? err.message : 'Failed to load appointments.');
    } finally {
      this.loading.set(false);
    }
  }

  async loadSilent(): Promise<void> {
    try {
      const { rows, error } = await this.api.all();
      if (!error && rows) {
        this.rows.set(rows);
      }
    } catch {
      // Silent sync
    }
  }

  filtered = computed(() => {
    const q = this.search().trim().toLowerCase();
    const f = this.filter();
    return this.rows().filter((a) => {
      if (f !== 'All' && a.status !== f) return false;
      if (!q) return true;
      const dateStr = this.fmtDate(a.appointmentDate).toLowerCase();
      const rawDate = (a.appointmentDate || '').toLowerCase();
      return (
        (a.referenceNo || '').toLowerCase().includes(q) ||
        (a.clientName || '').toLowerCase().includes(q) ||
        (a.clientEmail || '').toLowerCase().includes(q) ||
        (a.contactNumber || '').toLowerCase().includes(q) ||
        (a.documentType || '').toLowerCase().includes(q) ||
        (a.purpose || '').toLowerCase().includes(q) ||
        (a.remarks || '').toLowerCase().includes(q) ||
        dateStr.includes(q) ||
        rawDate.includes(q)
      );
    });
  });

  countByStatus(s: AppointmentStatus): number {
    return this.rows().filter((a) => a.status === s).length;
  }

  pill(s: AppointmentStatus): string {
    return STATUS_PILL[s];
  }

  // ---- Actions ----

  pickDetails(a: Appointment): void {
    this.detailPick = a;
    this.loadAuditForAppointment(a.id);
  }

  approve(a: Appointment): void {
    this.commit(
      this.api.setStatus(a.id, 'Approved', a.remarks, a.referenceNo, a),
      `Appointment ${a.referenceNo} approved.`,
    );
  }

  pickReject(a: Appointment): void {
    this.rejectPick = a;
    this.rejectRemarks = '';
    this.actionError.set('');
  }

  async confirmReject(): Promise<void> {
    if (!this.rejectPick) return;
    if (!this.rejectRemarks.trim()) {
      this.actionError.set('Remarks are required when rejecting an appointment.');
      return;
    }
    this.acting = true;
    const res = await this.api.setStatus(
      this.rejectPick.id,
      'Rejected',
      this.rejectRemarks.trim(),
      this.rejectPick.referenceNo,
      this.rejectPick,
    );
    this.acting = false;
    if (res.error) {
      this.actionError.set(res.error);
      return;
    }
    const ref = this.rejectPick.referenceNo;
    this.rejectPick = null;
    this.showToast(res.feedback || `Appointment ${ref} rejected.`);
    await this.load();
  }

  pickReschedule(a: Appointment): void {
    this.reschedPick = a;
    this.reschedDate = a.appointmentDate;
    this.reschedTime = a.appointmentTime;
    this.reschedRemarks = '';
    this.actionError.set('');
  }

  async confirmReschedule(): Promise<void> {
    if (!this.reschedPick) return;
    if (!this.reschedDate || !this.reschedTime) {
      this.actionError.set('Please choose a new date and time.');
      return;
    }
    const d = new Date(this.reschedDate + 'T00:00:00');
    if (isNaN(d.getTime()) || d.getTime() <= Date.now() - 86400000) {
      this.actionError.set('The new date must be in the future.');
      return;
    }
    if (d.getDay() === 0) {
      this.actionError.set('The office is closed on Sundays. Please choose another date.');
      return;
    }
    this.acting = true;
    const res = await this.api.reschedule(
      this.reschedPick.id,
      this.reschedDate,
      this.reschedTime,
      this.reschedRemarks.trim(),
      this.reschedPick.referenceNo,
      this.reschedPick,
    );
    this.acting = false;
    if (res.error) {
      this.actionError.set(res.error);
      return;
    }
    const ref = this.reschedPick.referenceNo;
    this.reschedPick = null;
    this.showToast(res.feedback || `Appointment ${ref} rescheduled.`);
    await this.load();
  }

  pickComplete(a: Appointment): void {
    this.commit(
      this.api.setStatus(a.id, 'Completed', a.remarks, a.referenceNo, a),
      `Appointment ${a.referenceNo} completed.`,
    );
  }

  pickCancel(a: Appointment): void {
    this.cancelPick = a;
    this.cancelRemarks = '';
    this.actionError.set('');
  }

  async confirmCancel(): Promise<void> {
    if (!this.cancelPick) return;
    this.acting = true;
    const res = await this.api.setStatus(
      this.cancelPick.id,
      'Cancelled',
      this.cancelRemarks.trim(),
      this.cancelPick.referenceNo,
      this.cancelPick,
    );
    this.acting = false;
    if (res.error) {
      this.actionError.set(res.error);
      return;
    }
    const ref = this.cancelPick.referenceNo;
    this.cancelPick = null;
    this.showToast(res.feedback || `Appointment ${ref} cancelled.`);
    await this.load();
  }

  /** One-shot action with toast + refresh (approve / complete). */
  private commit(p: Promise<{ error: string | null; feedback: string }>, defaultMsg: string): void {
    p.then(async (res) => {
      if (res.error) {
        this.pageError.set(res.error);
        return;
      }
      this.showToast(res.feedback || defaultMsg);
      await this.load();
    });
  }

  private showToast(msg: string): void {
    this.toast.set(msg);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 2600);
  }

  aptStatusClass(s: string): string {
    const map: Record<string, string> = {
      Pending: 'apt-sp-pending',
      Approved: 'apt-sp-approved',
      Rejected: 'apt-sp-rejected',
      Rescheduled: 'apt-sp-resched',
      Completed: 'apt-sp-completed',
      Cancelled: 'apt-sp-cancelled',
    };
    return map[s] ?? 'apt-sp-pending';
  }

  aptStatusIcon(s: string): string {
    const map: Record<string, string> = {
      Pending: 'clock',
      Approved: 'check-circle',
      Rejected: 'x',
      Rescheduled: 'calendar',
      Completed: 'check-circle',
      Cancelled: 'calendar-x',
    };
    return map[s] ?? 'clock';
  }

  fmtDate(iso: string): string {
    if (!iso) return '—';
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  fmtTime(hhmm: string): string {
    if (!hhmm) return '—';
    const [h, m] = hhmm.split(':').map(Number);
    const hour12 = h > 12 ? h - 12 : h === 0 ? 12 : h;
    const ampm = h >= 12 ? 'PM' : 'AM';
    return `${hour12}:${String(m ?? 0).padStart(2, '0')} ${ampm}`;
  }

  fmtDateTime(iso: string): string {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function buildSlots(): { value: string; label: string }[] {
  return Array.from({ length: 15 }, (_, i) => {
    const h = 9 + Math.floor(i / 2);
    const m = i % 2 === 0 ? '00' : '30';
    const hour12 = h > 12 ? h - 12 : h;
    const ampm = h >= 12 ? 'PM' : 'AM';
    return { value: `${pad(h)}:${m}`, label: `${hour12}:${m} ${ampm}` };
  });
}
