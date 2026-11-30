import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Appointment } from '../core/appointments';
import { UiIcon } from './icon';
import { UiModal } from './modal';

export interface AppointmentAuditDetails {
  approvedBy?: string;
  approvedByRole?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedByRole?: string;
  rejectionReason?: string;
  rejectedAt?: string;
  rescheduledBy?: string;
  rescheduledByRole?: string;
  previousDate?: string;
  previousTime?: string;
  newDate?: string;
  newTime?: string;
  rescheduleReason?: string;
  rescheduledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  cancelledAt?: string;
}

@Component({
  selector: 'app-appointment-modal',
  standalone: true,
  imports: [UiModal, UiIcon],
  template: `
    <ui-modal [open]="open" width="650px" footClass="rd-modal-foot" (close)="onClose()">
      <ng-template #head>
        <header class="rd-modal-header">
          <!-- Top right gold decorative swoosh -->
          <svg class="rd-header-swoosh" viewBox="0 0 200 90" fill="none">
            <path d="M10 0 C70 45 130 75 200 45" stroke="#c9a544" stroke-width="1.8" opacity="0.65" />
            <path d="M40 0 C95 32 150 52 200 15" stroke="#c9a544" stroke-width="1.2" opacity="0.4" />
          </svg>

          <div class="rd-header-left">
            <!-- NOTARIX Scales of Justice Logo in Gold -->
            <svg class="rd-scales-logo" viewBox="0 0 64 64" fill="none" stroke="#d5ae4f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="32" cy="9" r="1.4" fill="#d5ae4f" stroke="none" />
              <path d="M32 12v36" />
              <path d="M12 18h40" />
              <path d="M12 18l-7 11M12 18l7 11" />
              <path d="M2.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M52 18l-7 11M52 18l7 11" />
              <path d="M42.5 29a9.5 7.5 0 0 0 19 0" />
              <path d="M22 52h20" />
              <path d="M25 48h14" />
            </svg>

            <div class="rd-header-divider"></div>

            <div class="rd-header-titles">
              <h2 class="rd-header-title">Appointment Details</h2>
              <p class="rd-header-sub">View complete information about this appointment.</p>
            </div>
          </div>

          <button type="button" class="rd-header-close" aria-label="Close" (click)="onClose()">
            <ui-icon name="close" size="18" />
          </button>
        </header>
      </ng-template>

      @if (appointment; as a) {
        <!-- Hero section with document wax seal art & prominent Reference Number -->
        <div class="rd-hero">
          <div class="doc-badge-wrap">
            <span class="sparkle sp-1">✦</span>
            <span class="sparkle sp-2">✦</span>
            <span class="sparkle sp-3">✦</span>
            <div class="doc-badge-circle">
              <!-- Legal document with green wax seal matching Records Details exactly -->
              <svg class="doc-badge-art" viewBox="0 0 64 64" fill="none">
                <path d="M16 8 H40 L50 18 V56 H16 Z" fill="#ffffff" stroke="#17483a" stroke-width="2.6" stroke-linejoin="round"/>
                <path d="M40 8 V18 H50" fill="#e8f3ef" stroke="#17483a" stroke-width="2.6" stroke-linejoin="round"/>
                <path d="M22 24 H36" stroke="#17483a" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M22 32 H42" stroke="#17483a" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M22 40 H38" stroke="#17483a" stroke-width="2.2" stroke-linecap="round"/>
                <circle cx="43" cy="45" r="9" fill="#17483a"/>
                <circle cx="43" cy="45" r="7" stroke="#256b57" stroke-width="1.5" stroke-dasharray="2 1"/>
                <circle cx="43" cy="45" r="5" fill="#205c4a"/>
                <path d="M38 52 L36 61 L40 58 L42 61 L42 53" fill="#17483a"/>
                <path d="M44 53 L45 61 L48 58 L51 61 L48 52" fill="#17483a"/>
              </svg>
            </div>
          </div>

          <div class="rd-hero-info">
            <div class="rd-hero-top">
              <span class="rd-hero-refno">{{ a.referenceNo }}</span>
              <span class="rd-status-pill" [class]="statusClass(a.status)">
                <ui-icon [name]="statusIcon(a.status)" size="13" />
                {{ a.status }}
              </span>
            </div>
            <div class="rd-hero-type">{{ a.documentType }}</div>
          </div>
        </div>

        <!-- Info Cards Grid (2-column layout matching Details modal visual hierarchy) -->
        <div class="rd-cards-grid">
          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="user" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Client Name</span>
              <strong class="rd-card-value">{{ a.clientName }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="mail" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Gmail</span>
              <strong class="rd-card-value">{{ a.clientEmail }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="phone" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Contact Number</span>
              <strong class="rd-card-value">{{ a.contactNumber }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="file" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Document Type</span>
              <strong class="rd-card-value">{{ a.documentType }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="calendar" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Appointment Date</span>
              <strong class="rd-card-value">{{ formatDate(a.appointmentDate) }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="clock" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Appointment Time</span>
              <strong class="rd-card-value">{{ formatTime(a.appointmentTime) }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="info" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Requested On</span>
              <strong class="rd-card-value">{{ formatDateTime(a.createdAt) }}</strong>
            </div>
          </div>

          <div class="rd-card">
            <div class="rd-card-icon"><ui-icon name="edit" size="19" /></div>
            <div class="rd-card-content">
              <span class="rd-card-label">Last Update</span>
              <strong class="rd-card-value">{{ formatDateTime(a.updatedAt) }}</strong>
            </div>
          </div>

          @if (a.purpose) {
            <div class="rd-card rd-card-wide">
              <div class="rd-card-icon"><ui-icon name="file" size="19" /></div>
              <div class="rd-card-content">
                <span class="rd-card-label">Purpose</span>
                <strong class="rd-card-value">{{ a.purpose }}</strong>
              </div>
            </div>
          }

          @if (a.remarks) {
            <div class="rd-card rd-card-wide">
              <div class="rd-card-icon"><ui-icon name="info" size="19" /></div>
              <div class="rd-card-content">
                <span class="rd-card-label">Remarks</span>
                <strong class="rd-card-value">{{ a.remarks }}</strong>
              </div>
            </div>
          }

          <!-- Action-Specific Audit Information -->
          @if (auditDetails; as ev) {
            @if (ev.approvedBy) {
              <div class="rd-card rd-card-wide rd-card-audit-approved">
                <div class="rd-card-icon" style="color: #059669"><ui-icon name="check-circle" size="19" /></div>
                <div class="rd-card-content">
                  <span class="rd-card-label">Approved By</span>
                  <strong class="rd-card-value">{{ ev.approvedBy }} ({{ ev.approvedByRole || 'Staff' }})</strong>
                  @if (ev.approvedAt) {
                    <span class="rd-card-sub">{{ formatDateTime(ev.approvedAt) }}</span>
                  }
                </div>
              </div>
            }

            @if (ev.rejectedBy) {
              <div class="rd-card rd-card-wide rd-card-audit-rejected">
                <div class="rd-card-icon" style="color: #dc2626"><ui-icon name="close" size="19" /></div>
                <div class="rd-card-content">
                  <span class="rd-card-label">Rejected By</span>
                  <strong class="rd-card-value">{{ ev.rejectedBy }} ({{ ev.rejectedByRole || 'Staff' }})</strong>
                  @if (ev.rejectionReason) {
                    <div class="rd-audit-row">
                      <b>Reason:</b> {{ ev.rejectionReason }}
                    </div>
                  }
                  @if (ev.rejectedAt) {
                    <span class="rd-card-sub">{{ formatDateTime(ev.rejectedAt) }}</span>
                  }
                </div>
              </div>
            }

            @if (ev.rescheduledBy) {
              <div class="rd-card rd-card-wide rd-card-audit-rescheduled">
                <div class="rd-card-icon" style="color: #2563eb"><ui-icon name="calendar" size="19" /></div>
                <div class="rd-card-content">
                  <span class="rd-card-label">Rescheduled By</span>
                  <strong class="rd-card-value">{{ ev.rescheduledBy }} ({{ ev.rescheduledByRole || 'Staff' }})</strong>
                  @if (ev.previousDate) {
                    <div class="rd-audit-row">
                      <b>Previous Schedule:</b> {{ formatDate(ev.previousDate) }} at {{ formatTime(ev.previousTime || '') }}
                    </div>
                  }
                  @if (ev.newDate) {
                    <div class="rd-audit-row">
                      <b>New Schedule:</b> {{ formatDate(ev.newDate) }} at {{ formatTime(ev.newTime || '') }}
                    </div>
                  }
                  @if (ev.rescheduleReason) {
                    <div class="rd-audit-row">
                      <b>Reason:</b> {{ ev.rescheduleReason }}
                    </div>
                  }
                  @if (ev.rescheduledAt) {
                    <span class="rd-card-sub">{{ formatDateTime(ev.rescheduledAt) }}</span>
                  }
                </div>
              </div>
            }

            @if (ev.cancelledBy === 'Client' || a.status === 'Cancelled') {
              <div class="rd-card rd-card-wide rd-card-audit-cancelled">
                <div class="rd-card-icon" style="color: #64748b"><ui-icon name="calendar-x" size="19" /></div>
                <div class="rd-card-content">
                  <span class="rd-card-label">Cancellation Initiated By</span>
                  <strong class="rd-card-value">Client ({{ a.clientName }})</strong>
                  @if (ev.cancellationReason) {
                    <div class="rd-audit-row">
                      <b>Reason:</b> {{ ev.cancellationReason }}
                    </div>
                  }
                  @if (ev.cancelledAt) {
                    <span class="rd-card-sub">{{ formatDateTime(ev.cancelledAt) }}</span>
                  }
                </div>
              </div>
            }
          }
        </div>

        <p class="rd-hint">Approved appointments do not create a notarization record. Records are created in Notarization Records only after the document is notarized.</p>
      }

      <ng-template #foot>
        <!-- Bottom left green & gold corner wave accent -->
        <svg class="rd-foot-wave" viewBox="0 0 120 56" fill="none">
          <path d="M0 56 L0 18 Q45 8 75 34 T120 56 Z" fill="#12332b" />
          <path d="M0 18 Q45 8 75 34 T120 56" stroke="#c9a544" stroke-width="1.8" />
        </svg>

        <div class="rd-foot-actions">
          @if (showGoToManagement) {
            <button class="btn-rd-secondary" type="button" (click)="onGoToManagement()">
              <ui-icon name="calendar" size="14" />
              <span>Go to Appointment Management</span>
            </button>
          }
          <button class="btn-rd-close" type="button" (click)="onClose()">
            <span>Close</span>
          </button>
        </div>
      </ng-template>
    </ui-modal>
  `,
  styles: [
    `
      /* Header with Dark Forest Green and Gold accents */
      .rd-modal-header {
        position: relative;
        background: radial-gradient(circle at 85% 15%, #184238 0%, #0d2720 100%);
        padding: 16px 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        overflow: hidden;
        border-bottom: 1px solid rgba(201, 165, 68, 0.28);
      }
      .rd-header-swoosh {
        position: absolute;
        top: 0;
        right: 0;
        width: 170px;
        height: 75px;
        pointer-events: none;
      }
      .rd-header-left {
        display: flex;
        align-items: center;
        gap: 14px;
        position: relative;
        z-index: 2;
      }
      .rd-scales-logo {
        width: 42px;
        height: 42px;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
        flex: none;
      }
      .rd-header-divider {
        width: 1px;
        height: 32px;
        background: rgba(201, 165, 68, 0.35);
      }
      .rd-header-titles {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .rd-header-title {
        color: #ffffff;
        font-family: 'Playfair Display', Georgia, serif;
        font-size: 19px;
        font-weight: 700;
        margin: 0;
        letter-spacing: -0.01em;
      }
      .rd-header-sub {
        color: rgba(255, 255, 255, 0.8);
        font-size: 12px;
        margin: 0;
      }
      .rd-header-close {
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
      .rd-header-close:hover {
        background: rgba(255, 255, 255, 0.15);
        transform: scale(1.05);
      }

      /* Hero section */
      .rd-hero {
        display: flex;
        align-items: center;
        gap: 20px;
        padding: 4px 6px 18px;
        border-bottom: 1px solid #f1f5f9;
      }
      .doc-badge-wrap {
        position: relative;
        width: 82px;
        height: 82px;
        display: grid;
        place-items: center;
        flex: none;
      }
      .doc-badge-circle {
        width: 74px;
        height: 74px;
        border-radius: 50%;
        background: linear-gradient(135deg, #e3f2ec 0%, #edf7f3 100%);
        border: 1px solid rgba(23, 72, 58, 0.12);
        display: grid;
        place-items: center;
      }
      .doc-badge-art {
        width: 50px;
        height: 50px;
      }
      .sparkle {
        position: absolute;
        pointer-events: none;
      }
      .sp-1 { top: 2px; right: 2px; font-size: 12px; color: #c9a544; }
      .sp-2 { bottom: 4px; left: -2px; font-size: 14px; color: #17483a; opacity: 0.85; }
      .sp-3 { top: 10px; left: 2px; font-size: 10px; color: #c9a544; }

      .rd-hero-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
      }
      .rd-hero-top {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .rd-hero-refno {
        font-family: inherit;
        font-size: 25px;
        font-weight: 800;
        color: #0f172a;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums lining-nums;
      }
      .rd-hero-type {
        font-size: 15px;
        color: #64748b;
        font-weight: 500;
      }

      /* Status Pills */
      .rd-status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 12px;
        border-radius: 20px;
        font-size: 12px;
        font-weight: 600;
        letter-spacing: 0.01em;
      }
      .rd-status-pill.st-pending {
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #fde68a;
      }
      .rd-status-pill.st-approved {
        background: #ecfdf5;
        color: #065f46;
        border: 1px solid #a7f3d0;
      }
      .rd-status-pill.st-rejected {
        background: #fef2f2;
        color: #991b1b;
        border: 1px solid #fecaca;
      }
      .rd-status-pill.st-rescheduled {
        background: #eff6ff;
        color: #1e40af;
        border: 1px solid #bfdbfe;
      }
      .rd-status-pill.st-cancelled {
        background: #f1f5f9;
        color: #475569;
        border: 1px solid #cbd5e1;
      }
      .rd-status-pill.st-completed {
        background: #f0fdf4;
        color: #166534;
        border: 1px solid #bbf7d0;
      }

      /* Cards Grid */
      .rd-cards-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-top: 18px;
        font-variant-numeric: tabular-nums lining-nums;
      }
      .rd-card {
        background: #f8fafc;
        border: 1px solid #eef2f6;
        border-radius: 12px;
        padding: 12px 16px;
        display: flex;
        align-items: center;
        gap: 14px;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      .rd-card:hover {
        background: #fdfefe;
        border-color: #cbd5e1;
      }
      .rd-card-wide {
        grid-column: 1 / -1;
      }
      .rd-card-icon {
        width: 32px;
        height: 32px;
        display: grid;
        place-items: center;
        color: #1e293b;
        flex: none;
      }
      .rd-card-content {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .rd-card-label {
        font-size: 11.5px;
        color: #64748b;
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.04em;
      }
      .rd-card-value {
        font-size: 14px;
        color: #0f172a;
        font-weight: 700;
        word-break: break-word;
        font-variant-numeric: tabular-nums lining-nums;
      }
      .rd-card-sub {
        font-size: 11.5px;
        color: #64748b;
        margin-top: 3px;
        font-variant-numeric: tabular-nums lining-nums;
      }
      .rd-audit-row {
        font-size: 12.5px;
        color: #334155;
        margin-top: 3px;
        line-height: 1.45;
        font-variant-numeric: tabular-nums lining-nums;
      }
      .rd-card-audit-approved {
        background: #f0fdf4;
        border-color: #bbf7d0;
      }
      .rd-card-audit-rejected {
        background: #fef2f2;
        border-color: #fecaca;
      }
      .rd-card-audit-rescheduled {
        background: #f0f9ff;
        border-color: #bae6fd;
      }
      .rd-card-audit-cancelled {
        background: #f8fafc;
        border-color: #cbd5e1;
      }

      .rd-hint {
        margin: 18px 0 0;
        padding: 12px 14px;
        background: #fffbeb;
        border: 1px solid #fef3c7;
        border-radius: 8px;
        font-size: 12px;
        color: #92400e;
        line-height: 1.5;
      }

      /* Modal Footer */
      .rd-modal-foot {
        background: #ffffff !important;
        border-top: 1px solid #f1f5f9;
        padding: 16px 24px;
        position: relative;
        overflow: hidden;
      }
      .rd-foot-wave {
        border-bottom-left-radius: 12px;
        position: absolute;
        left: 0;
        bottom: 0;
        width: 105px;
        height: 52px;
        pointer-events: none;
      }
      .rd-foot-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
        width: 100%;
        position: relative;
        z-index: 2;
      }
      .btn-rd-close {
        background: #12332b;
        color: #ffffff;
        border: 0;
        border-radius: 10px;
        padding: 10px 24px;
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
      .btn-rd-close:hover {
        background: #0d2720;
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(18, 51, 43, 0.35);
      }
      .btn-rd-secondary {
        background: #f1f5f9;
        color: #1e293b;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        padding: 10px 18px;
        font-family: inherit;
        font-size: 13.5px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        transition: all 0.15s ease;
      }
      .btn-rd-secondary:hover {
        background: #e2e8f0;
        border-color: #94a3b8;
      }

      @media (max-width: 640px) {
        .rd-cards-grid {
          grid-template-columns: 1fr;
        }
        .rd-hero-refno {
          font-size: 21px;
        }
        .rd-header-title {
          font-size: 16px;
        }
        .rd-scales-logo {
          width: 36px;
          height: 36px;
        }
        .rd-foot-actions {
          flex-direction: column-reverse;
          gap: 8px;
        }
        .btn-rd-close, .btn-rd-secondary {
          width: 100%;
          justify-content: center;
        }
      }
    `,
  ],
})
export class AppointmentDetailsModalComponent {
  private router = inject(Router);

  @Input() open = false;
  @Input() appointment: Appointment | null = null;
  @Input() auditDetails: AppointmentAuditDetails | null = null;
  @Input() showGoToManagement = false;

  @Output() close = new EventEmitter<void>();
  @Output() goToManagement = new EventEmitter<void>();

  onClose(): void {
    this.close.emit();
  }

  onGoToManagement(): void {
    this.goToManagement.emit();
    if (this.appointment) {
      this.router.navigate(['/appointments'], { queryParams: { id: this.appointment.id } });
    } else {
      this.router.navigate(['/appointments']);
    }
  }

  statusClass(status: string): string {
    switch (status) {
      case 'Pending':
        return 'st-pending';
      case 'Approved':
        return 'st-approved';
      case 'Rejected':
        return 'st-rejected';
      case 'Rescheduled':
        return 'st-rescheduled';
      case 'Cancelled':
        return 'st-cancelled';
      case 'Completed':
        return 'st-completed';
      default:
        return 'st-pending';
    }
  }

  statusIcon(status: string): string {
    switch (status) {
      case 'Pending':
        return 'clock';
      case 'Approved':
        return 'check-circle';
      case 'Rejected':
        return 'close';
      case 'Rescheduled':
        return 'calendar';
      case 'Cancelled':
        return 'calendar-x';
      case 'Completed':
        return 'check';
      default:
        return 'info';
    }
  }

  formatDate(iso: string): string {
    if (!iso) return '—';
    try {
      const parts = iso.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
      return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return iso;
    }
  }

  formatTime(val: string): string {
    if (!val) return '—';
    try {
      const [h, m] = val.split(':');
      if (h !== undefined && m !== undefined) {
        const hour = parseInt(h, 10);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const displayHour = hour % 12 || 12;
        return `${displayHour}:${m} ${ampm}`;
      }
      return val;
    } catch {
      return val;
    }
  }

  formatDateTime(iso: string): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
      return `${dateStr}, ${timeStr}`;
    } catch {
      return iso;
    }
  }
}
