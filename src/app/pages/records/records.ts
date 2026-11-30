import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/auth';
import { RecordsService } from '../../core/records';
import { ActivityLogService } from '../../core/activity';
import { DocTypesService } from '../../core/doctypes';
import {
  FORM_STATUSES,
  LOCATIONS,
  NotarizationRecord,
  RecordStatus,
  STATUSES,
  fmtDate,
  locationFor,
} from '../../core/models';
import { UiIcon } from '../../shared/icon';
import { UiModal } from '../../shared/modal';

interface RecordForm {
  id: number | null;
  documentNo: string;
  type: string;
  clientName: string;
  dateNotarized: string;
  status: RecordStatus;
  location: string;
}

@Component({
  selector: 'app-records',
  imports: [FormsModule, UiIcon, UiModal],
  template: `
    <div class="pg">
      <header class="page-head no-print">
        <h1>Notarization Records</h1>
        <p>All notarized documents recorded by the office, kept organized and traceable.</p>
      </header>

      <div class="toolbar no-print">
        <div class="rc-search">
          <ui-icon name="search" size="16" />
        

<input
  name="recSearch"
  placeholder="Search document number, client, or type"
  [ngModel]="search"
  (input)="onSearchInput($event)"
/>


        </div>

        <button class="btn btn-light" type="button" (click)="openFilter()">
          <ui-icon name="filter" size="15" /> Filter
          @if (fApplied) { <span class="filter-dot"></span> }
        </button>

        <!-- Bulk Selection Toggle -->
        @if (!selectionMode) {
          <button class="btn btn-select" type="button" (click)="enterSelectionMode()">
            <ui-icon name="check" size="14" /> Select
          </button>
        } @else {
          <button class="btn btn-cancel-select" type="button" (click)="exitSelectionMode()">
            <ui-icon name="x" size="14" /> Cancel Selection
          </button>
        }

        <button class="btn btn-green add-btn" type="button" (click)="openAdd()">
          <ui-icon name="plus" size="16" /> Add Record
        </button>
      </div>

      <section class="panel">
        @if (selectionMode && selected.length > 0) {
          <div class="bulk-bar">
            <div class="bulk-bar-left">
              <div class="bulk-sel-badge">
                <ui-icon name="check" size="13" />
                <span>{{ selected.length }} record{{ selected.length === 1 ? '' : 's' }} selected</span>
              </div>
            </div>
            <div class="bulk-bar-actions">
              <select class="field bulk-status" name="bulkStatus" [ngModel]="bulkStatus" (ngModelChange)="bulkStatus = $event">
                <option value="">Change status…</option>
                @for (s of formStatuses; track s) {
                  <option [value]="s">{{ s }}</option>
                }
              </select>
              <select class="field bulk-location" name="bulkLocation" [ngModel]="bulkLocation" (ngModelChange)="bulkLocation = $event" [disabled]="!!bulkStatus">
                <option value="">Change location…</option>
                @for (l of locations; track l) {
                  <option [value]="l">{{ l }}</option>
                }
              </select>
              <button class="btn btn-green" type="button" [disabled]="!bulkStatus && !bulkLocation" (click)="applyBulk()">
                <ui-icon name="edit" size="14" /> Update
              </button>
              <button class="btn btn-red" type="button" (click)="openBulkDelete()">
                <ui-icon name="trash" size="14" /> Delete
              </button>
              <button class="btn btn-light bulk-clear-btn" type="button" (click)="clearSelection()">
                Clear
              </button>
            </div>
          </div>
        }

        <div class="table-wrap">
          <table class="table">
            <thead>
  <tr>
    @if (selectionMode) {
      <th class="select-col">
        <input
          type="checkbox"
          aria-label="Select all records on this page"
          [checked]="allPageSelected"
          [indeterminate]="somePageSelected && !allPageSelected"
          (change)="toggleAllPage($any($event.target).checked)"
          [disabled]="pagedRows.length === 0"
        />
      </th>
    }
    <th>Doc No.</th>
    <th>Type</th>
    <th>Client</th>
    <th>Date</th>
    <th>Status</th>
    <th>Location</th>
  </tr>
</thead>
            <tbody>
              @for (r of pagedRows; track r.id) {
                <tr class="record-row" [class.picked-row]="selectionMode && selected.includes(r.id)" (click)="onRowClick(r, $event)">
  @if (selectionMode) {
    <td class="select-col" (click)="$event.stopPropagation()">
      <input
        type="checkbox"
        [attr.aria-label]="'Select record ' + r.documentNo"
        [checked]="selected.includes(r.id)"
        (click)="testCheckbox(r.id, $event)"
      />
    </td>
  }

  <td class="td-doc">
    <b class="doc-no" [title]="r.clientName">
      {{ r.documentNo }}
    </b>
  </td>

                  <td>{{ r.type }}</td>
                  <td>{{ r.clientName }}</td>
                  <td>{{ fmt(r.dateNotarized) }}</td>
                  <td class="td-status" (click)="$event.stopPropagation()">
                    <select
                      class="field row-field"
                      [attr.name]="'rowStatus' + r.id"
                      [ngModel]="r.status"
                      (ngModelChange)="setStatus(r, $event)"
                    >
                      @for (s of rowStatuses(r); track s) {
                        <option [value]="s">{{ s }}</option>
                      }
                    </select>
                  </td>
                  <td class="td-loc" (click)="$event.stopPropagation()">
                    @if (locationLocked(r)) {
                      <input
                        class="field row-field field-locked"
                        [attr.name]="'rowLocLock' + r.id"
                        [value]="r.location"
                        disabled
                        [title]="'Assigned automatically: ' + r.status"
                      />
                    } @else {
                      <select
                        class="field row-field"
                        [attr.name]="'rowLoc' + r.id"
                        [ngModel]="r.location"
                        (ngModelChange)="setLocation(r, $event)"
                      >
                        @for (l of locations; track l) {
                          <option [value]="l">{{ l }}</option>
                        }
                      </select>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td [attr.colspan]="selectionMode ? 7 : 6" class="empty">No notarization records found.</td></tr>
              }
            </tbody>
          </table>
        </div>

        <div class="table-foot">
          <span>{{ countText }}</span>
          <div class="pager">
            <button type="button" [disabled]="clampedPage <= 1" (click)="go(clampedPage - 1)" aria-label="Previous page">
              <ui-icon name="chev-left" size="15" />
            </button>
            @for (p of pageCountList; track p) {
              <button type="button" [class.on]="p === clampedPage" (click)="go(p)">{{ p }}</button>
            }
            <button type="button" [disabled]="clampedPage >= pageCount" (click)="go(clampedPage + 1)" aria-label="Next page">
              <ui-icon name="chev-right" size="15" />
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- add / edit modal (visually consistent with Details modal) -->
    <ui-modal [open]="formOpen" width="650px" (close)="closeForm()">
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
              <h2 class="rd-header-title">{{ form.id ? 'Edit Notarization Record' : 'New Notarization Record' }}</h2>
              <p class="rd-header-sub">
                {{ form.id ? 'Update the information of this notarization record.' : 'Enter document details to record a new notarization entry.' }}
              </p>
            </div>
          </div>

          <button type="button" class="rd-header-close" aria-label="Close" (click)="closeForm()">
            <ui-icon name="close" size="18" />
          </button>
        </header>
      </ng-template>

      <!-- Form Cards Grid (2-column layout matching Details modal visual hierarchy) -->
      <div class="form-cards-grid">
        <!-- Field 1: Document Number -->
        <div class="form-card">
          <label class="form-card-label" for="fdoc">
            <span class="lbl-left">
              <ui-icon name="file" size="15" />
              <span>Document Number</span>
              <span class="lbl-req">*</span>
            </span>
            @if (!form.id) {
              <span class="badge-auto-doc">Auto-Generated</span>
            }
          </label>
          <div class="doc-input-wrap">
            <input
              id="fdoc"
              class="field form-card-input"
              name="fdoc"
              placeholder="e.g. 2026-0001"
              [ngModel]="form.documentNo"
              (ngModelChange)="form.documentNo = $event"
              [readonly]="!form.id"
              [class.is-auto]="!form.id"
              [class.invalid]="submitted && !form.documentNo.trim()"
            />
            @if (!form.id) {
              <button
                type="button"
                class="btn-doc-refresh"
                (click)="regenerateDocNo()"
                title="Refresh next available document number"
              >
                <ui-icon name="history" size="14" />
              </button>
            }
          </div>
          @if (!form.id) {
            <small class="field-hint">Shared legal sequence for Palasan Law Office ({{ currentYear }}).</small>
          }
        </div>

        <!-- Field 2: Document Type -->
        <div class="form-card">
          <label class="form-card-label" for="ftype">
            <span class="lbl-left">
              <ui-icon name="list" size="15" />
              <span>Document Type</span>
              <span class="lbl-req">*</span>
            </span>
          </label>
          <select
            id="ftype"
            class="field form-card-input"
            name="ftype"
            [ngModel]="form.type"
            (ngModelChange)="form.type = $event"
            [class.invalid]="submitted && !form.type"
          >
            <option value="" disabled>Select document type…</option>
            @for (t of typeNames; track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
        </div>

        <!-- Field 3: Client Name -->
        <div class="form-card">
          <label class="form-card-label" for="fclient">
            <span class="lbl-left">
              <ui-icon name="user" size="15" />
              <span>Client Name</span>
              <span class="lbl-req">*</span>
            </span>
          </label>
          <input
            id="fclient"
            class="field form-card-input"
            name="fclient"
            placeholder="Full name of the client"
            [ngModel]="form.clientName"
            (ngModelChange)="form.clientName = $event"
            [class.invalid]="submitted && !form.clientName.trim()"
          />
        </div>

        <!-- Field 4: Date Notarized -->
        <div class="form-card">
          <label class="form-card-label" for="fdate">
            <span class="lbl-left">
              <ui-icon name="calendar" size="15" />
              <span>Date Notarized</span>
              <span class="lbl-req">*</span>
            </span>
          </label>
          <input
            id="fdate"
            class="field form-card-input"
            type="date"
            name="fdate"
            [ngModel]="form.dateNotarized"
            (ngModelChange)="form.dateNotarized = $event"
            [class.invalid]="submitted && !form.dateNotarized"
          />
        </div>

        <!-- Field 5: Status -->
        <div class="form-card">
          <label class="form-card-label" for="fstatus">
            <span class="lbl-left">
              <ui-icon name="check-circle" size="15" />
              <span>Status</span>
              <span class="lbl-req">*</span>
            </span>
          </label>
          <select
            id="fstatus"
            class="field form-card-input"
            name="fstatus"
            [ngModel]="form.status"
            (ngModelChange)="form.status = $event; form.location = locationFor(form.status)"
          >
            @for (s of formStatuses; track s) {
              <option [value]="s">{{ s }}</option>
            }
          </select>
        </div>

        <!-- Field 6: Location -->
        <div class="form-card">
          <label class="form-card-label" for="floc">
            <span class="lbl-left">
              <ui-icon name="map-pin" size="15" />
              <span>Location</span>
            </span>
            <span class="badge-locked-doc">Auto-assigned</span>
          </label>
          <input
            id="floc"
            class="field form-card-input field-locked"
            name="floc"
            [value]="form.location"
            disabled
            [title]="'Assigned automatically: ' + form.status"
          />
        </div>
      </div>

      <!-- Errors -->
      @if (submitted && !formValid) {
        <div class="form-error">
          <ui-icon name="close" size="14" /> Please fill in all required fields.
        </div>
      }

      @if (hasDuplicateDocumentNo) {
        <div class="form-error">
          <ui-icon name="close" size="14" /> Document number already exists. Please enter a different document number.
        </div>
      }

      <ng-template #foot>
        <!-- Bottom left green & gold corner wave accent matching Details modal -->
        <svg class="rd-foot-wave" viewBox="0 0 120 56" fill="none">
          <path d="M0 56 L0 18 Q45 8 75 34 T120 56 Z" fill="#12332b" />
          <path d="M0 18 Q45 8 75 34 T120 56" stroke="#c9a544" stroke-width="1.8" />
        </svg>

        <div class="rd-foot-actions">
          <button class="btn-form-cancel" type="button" (click)="closeForm()">
            <span>Cancel</span>
          </button>
          <button class="btn-form-save" type="button" (click)="saveForm()">
            <ui-icon name="check" size="15" />
            <span>{{ form.id ? 'Save Changes' : 'Add Record' }}</span>
          </button>
        </div>
      </ng-template>
    </ui-modal>

    <!-- view details modal (matches sample UI design) -->
    <ui-modal [open]="viewRec !== null" width="650px" footClass="rd-modal-foot" (close)="viewRec = null">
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
              <h2 class="rd-header-title">Notarization Record Details</h2>
              <p class="rd-header-sub">View complete information about this notarization record.</p>
            </div>
          </div>

          <button type="button" class="rd-header-close" aria-label="Close" (click)="viewRec = null">
            <ui-icon name="close" size="18" />
          </button>
        </header>
      </ng-template>

      @if (viewRec; as vr) {
        <!-- Hero section with document seal art & prominent Doc No -->
        <div class="rd-hero">
          <div class="doc-badge-wrap">
            <span class="sparkle sp-1">✦</span>
            <span class="sparkle sp-2">✦</span>
            <span class="sparkle sp-3">✦</span>
            <div class="doc-badge-circle">
              <svg class="doc-badge-art" viewBox="0 0 64 64" fill="none">
                <!-- Paper sheet -->
                <path d="M16 8 H40 L50 18 V56 H16 Z" fill="#ffffff" stroke="#17483a" stroke-width="2.6" stroke-linejoin="round"/>
                <path d="M40 8 V18 H50" fill="#e8f3ef" stroke="#17483a" stroke-width="2.6" stroke-linejoin="round"/>
                <!-- Text lines -->
                <path d="M22 24 H36" stroke="#17483a" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M22 32 H42" stroke="#17483a" stroke-width="2.2" stroke-linecap="round"/>
                <path d="M22 40 H38" stroke="#17483a" stroke-width="2.2" stroke-linecap="round"/>
                <!-- Green wax seal -->
                <circle cx="43" cy="45" r="9" fill="#17483a"/>
                <circle cx="43" cy="45" r="7" stroke="#256b57" stroke-width="1.5" stroke-dasharray="2 1"/>
                <circle cx="43" cy="45" r="5" fill="#205c4a"/>
                <!-- Ribbons -->
                <path d="M38 52 L36 61 L40 58 L42 61 L42 53" fill="#17483a"/>
                <path d="M44 53 L45 61 L48 58 L51 61 L48 52" fill="#17483a"/>
              </svg>
            </div>
          </div>

          <div class="rd-hero-info">
            <div class="rd-hero-top">
              <span class="rd-hero-docno">{{ vr.documentNo }}</span>
              <span class="rd-status-pill" [class]="statusClass(vr.status)">
                @if (vr.status === 'Submitted') {
                  <ui-icon name="check-circle" size="14" />
                } @else {
                  <ui-icon name="clock" size="14" />
                }
                {{ vr.status }}
              </span>
            </div>
            <div class="rd-hero-type">{{ vr.type }}</div>
          </div>
        </div>

        <!-- 6 Info Cards Grid -->
        <div class="rd-cards-grid">
          <!-- Card 1: Document Type -->
          <div class="rd-card">
            <div class="rd-card-icon">
              <ui-icon name="file" size="19" />
            </div>
            <div class="rd-card-content">
              <span class="rd-card-label">Document Type</span>
              <strong class="rd-card-value">{{ vr.type }}</strong>
            </div>
          </div>

          <!-- Card 2: Client Name -->
          <div class="rd-card">
            <div class="rd-card-icon">
              <ui-icon name="user" size="19" />
            </div>
            <div class="rd-card-content">
              <span class="rd-card-label">Client Name</span>
              <strong class="rd-card-value">{{ vr.clientName }}</strong>
            </div>
          </div>

          <!-- Card 3: Date Notarized -->
          <div class="rd-card">
            <div class="rd-card-icon">
              <ui-icon name="calendar" size="19" />
            </div>
            <div class="rd-card-content">
              <span class="rd-card-label">Date Notarized</span>
              <strong class="rd-card-value">{{ fmt(vr.dateNotarized) }}</strong>
            </div>
          </div>

          <!-- Card 4: Location -->
          <div class="rd-card">
            <div class="rd-card-icon">
              <ui-icon name="map-pin" size="19" />
            </div>
            <div class="rd-card-content">
              <span class="rd-card-label">Location</span>
              <strong class="rd-card-value">{{ vr.location }}</strong>
            </div>
          </div>

          <!-- Card 5: Status -->
          <div class="rd-card">
            <div class="rd-card-icon status-badge-icon" [class]="statusClass(vr.status)">
              <ui-icon name="check" size="15" />
            </div>
            <div class="rd-card-content">
              <span class="rd-card-label">Status</span>
              <div class="rd-card-status-wrap">
                <span class="rd-status-pill inline" [class]="statusClass(vr.status)">
                  @if (vr.status === 'Submitted') {
                    <ui-icon name="check-circle" size="13" />
                  } @else {
                    <ui-icon name="clock" size="13" />
                  }
                  {{ vr.status }}
                </span>
              </div>
            </div>
          </div>

          <!-- Card 6: Additional Information -->
          <div class="rd-card">
            <div class="rd-card-icon">
              <ui-icon name="info" size="19" />
            </div>
            <div class="rd-card-content">
              <span class="rd-card-label">Additional Information</span>
              <span class="rd-card-muted-italic">No additional notes for this record.</span>
            </div>
          </div>
        </div>
      }

      <ng-template #foot>
        <!-- Bottom left green & gold corner wave accent -->
        <svg class="rd-foot-wave" viewBox="0 0 120 56" fill="none">
          <path d="M0 56 L0 18 Q45 8 75 34 T120 56 Z" fill="#12332b" />
          <path d="M0 18 Q45 8 75 34 T120 56" stroke="#c9a544" stroke-width="1.8" />
        </svg>

        <!-- Right-aligned action buttons (ONLY Delete Record & Edit Record, NO Close button) -->
        <div class="rd-foot-actions">
          @if (viewRec; as vr) {
            <button class="btn-rd-delete" type="button" (click)="deleteFromView(vr)">
              <ui-icon name="trash" size="15" />
              <span>Delete Record</span>
            </button>
            <button class="btn-rd-edit" type="button" (click)="editFromView(vr)">
              <ui-icon name="edit" size="15" />
              <span>Edit Record</span>
            </button>
          }
        </div>
      </ng-template>
    </ui-modal>

    <!-- filter -->
    <ui-modal [open]="filterOpen" title="Filter Records" width="460px" (close)="filterOpen = false">
      <div class="form-grid">
        <div class="fg">
          <label class="lbl">Document Type</label>
          <select class="field" name="fltType" [ngModel]="fTypeDraft" (ngModelChange)="fTypeDraft = $event">
            <option value="">All document types</option>
            @for (t of typeNames; track t) {
              <option [value]="t">{{ t }}</option>
            }
          </select>
        </div>
        <div class="fg">
          <label class="lbl">Status</label>
          <select class="field" name="fltStatus" [ngModel]="fStatusDraft" (ngModelChange)="fStatusDraft = $event">
            <option value="">All statuses</option>
            @for (s of statuses; track s) {
              <option [value]="s">{{ s }}</option>
            }
          </select>
        </div>
      </div>
      <ng-template #foot>
        <button class="btn btn-light" type="button" (click)="clearFilter()">Clear</button>
        <button class="btn btn-green" type="button" (click)="applyFilter()">Apply Filters</button>
      </ng-template>
    </ui-modal>

    <!-- bulk delete confirm -->
    <ui-modal [open]="bulkDeleteOpen" title="Delete Selected Records" width="440px" (close)="bulkDeleteOpen = false">
      <p class="del-text">
        Delete <b>{{ selected.length }} selected record{{ selected.length === 1 ? '' : 's' }}</b>?
        This action cannot be undone.
      </p>
      <ng-template #foot>
        <button class="btn btn-light" type="button" (click)="bulkDeleteOpen = false">Cancel</button>
        <button class="btn btn-red" type="button" (click)="confirmBulkDelete()">Delete Selected</button>
      </ng-template>
    </ui-modal>

    <!-- delete confirm -->
    <ui-modal [open]="delRec !== null" title="Delete Record" width="440px" (close)="delRec = null">
      <p class="del-text">
        Delete record <b class="doc-no">{{ delRec?.documentNo }}</b> for client
        <b>{{ delRec?.clientName }}</b>? This action cannot be undone.
      </p>
      <ng-template #foot>
        <button class="btn btn-light" type="button" (click)="delRec = null">Cancel</button>
        <button class="btn btn-red" type="button" (click)="confirmDelete()">Delete</button>
      </ng-template>
    </ui-modal>

    @if (toast()) {
      <div class="toast"><ui-icon name="check" size="16" /> {{ toast() }}</div>
    }
  `,
  styles: [
    `
      .toolbar { display: flex; align-items: center; gap: 12px; margin: 0 0 22px; flex-wrap: wrap; }
      .rc-search {
        display: flex;
        align-items: center;
        gap: 9px;
        border: 1px solid #ddd8ca;
        border-radius: 10px;
        padding: 0 12px;
        height: 42px;
        width: 330px;
        max-width: 100%;
        background: #fff;
        transition: border-color 0.15s, box-shadow 0.15s;
      }
      
      .rc-search:focus-within { border-color: var(--gold); box-shadow: 0 0 0 3px rgba(201, 165, 68, 0.14); }
      .rc-search .app-icon { color: #97a0ac; }
      .rc-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font-family: inherit; font-size: 13.5px; color: var(--ink); }
      .rc-search input::placeholder { color: #9aa3b0; }
      .toolbar .btn { height: 42px; }
      .add-btn { margin-left: auto; }

      .filter-dot {
        position: absolute;
        top: -3px;
        right: -4px;
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: var(--gold);
        border: 2px solid #f4f1e9;
      }

  
.select-col {
  width: 38px;
  min-width: 38px;
  text-align: center;
  position: relative;
  z-index: 20;
}

.select-col input[type='checkbox'] {
  display: inline-block;
  width: 18px;
  height: 18px;
  accent-color: var(--navy);
  cursor: pointer;
  pointer-events: auto;
  position: relative;
  z-index: 21;
  margin: 0;
}

      .toolbar .btn { position: relative; }

      /* compact table so checkbox → action columns all fit on screen */
      .table th { padding: 11px 6px; font-size: 10.5px; letter-spacing: 0.06em; }
      .table td { padding: 10px 6px; font-size: 13px; }
      .table td .doc-no { font-size: 13px; }

      /* Clickable record row */
      .record-row {
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .record-row:hover td {
        background-color: #f7f9f8;
      }
      .record-row:hover .doc-no {
        color: var(--green-900);
      }
      .record-row .td-status,
      .record-row .td-loc,
      .record-row .select-col {
        cursor: default;
      }
      .record-row.picked-row td {
        background-color: #fdf8e1 !important;
      }
      .record-row.picked-row:hover td {
        background-color: #fbf3cc !important;
      }

      /* Clickable record row */
      .record-row {
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .record-row:hover td {
        background-color: #f7f9f8;
      }
      .record-row:hover .doc-no {
        color: var(--green-900);
      }
      .record-row .td-status,
      .record-row .td-loc,
      .record-row .td-actions,
      .record-row .select-col {
        cursor: default;
      }
      .record-row.picked-row td {
        background-color: #fdf8e1 !important;
      }
      .record-row.picked-row:hover td {
        background-color: #fbf3cc !important;
      }

      /* checkbox is part of the Doc No. column */
      .doc-wrap { display: flex; align-items: center; gap: 7px; }
      .doc-wrap input[type='checkbox'] {
        width: 15px;
        height: 15px;
        accent-color: var(--navy);
        cursor: pointer;
        flex: 0 0 auto;
      }
      .picked-row td { background: #fbf8ee; }

      /* inline Status / Location controls — fixed width so text never clips */
      td .row-field {
        width: 118px;
        min-width: 118px;
        height: 36px;
        font-size: 12.5px;
        padding: 5px 8px;
      }
      td select.row-field { padding-right: 22px; }

      /* very narrow windows: fold the Type column away (still in View/Edit/search) */
      @media (max-width: 1020px) {
        .table th:nth-of-type(3),
        .table td:nth-of-type(3) { display: none; }
      }

      /* ── Bulk Selection Button ── */
      .btn-select {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 42px;
        padding: 0 16px;
        border: 1.5px solid var(--navy);
        background: #ffffff;
        color: var(--navy);
        font-size: 13.5px;
        font-weight: 600;
        border-radius: 10px;
        cursor: pointer;
        transition: background 0.15s, color 0.15s, border-color 0.15s, box-shadow 0.15s;
      }
      .btn-select:hover {
        background: var(--navy);
        color: #ffffff;
        box-shadow: 0 2px 8px rgba(23,72,58,0.18);
      }

      .btn-cancel-select {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 42px;
        padding: 0 16px;
        border: 1.5px solid #d1d5db;
        background: #f8fafc;
        color: #64748b;
        font-size: 13.5px;
        font-weight: 600;
        border-radius: 10px;
        cursor: pointer;
        transition: background 0.15s, color 0.15s, border-color 0.15s;
      }
      .btn-cancel-select:hover {
        background: #f1f5f9;
        border-color: #9ca3af;
        color: #374151;
      }

      /* ── Bulk Action Bar ── */
      .bulk-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        background: linear-gradient(135deg, #f9f6ea 0%, #fdfbf3 100%);
        border: 1.5px solid #e5d99a;
        border-radius: 12px;
        padding: 10px 16px;
        margin: 0 0 14px;
        box-shadow: 0 2px 8px rgba(201,165,68,0.10);
        animation: slideDown 0.18s ease;
      }
      @keyframes slideDown {
        from { opacity: 0; transform: translateY(-6px); }
        to   { opacity: 1; transform: translateY(0); }
      }

      .bulk-bar-left {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-shrink: 0;
      }

      .bulk-sel-badge {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        background: var(--navy);
        color: #ffffff;
        font-size: 13px;
        font-weight: 700;
        padding: 5px 13px 5px 10px;
        border-radius: 20px;
        letter-spacing: 0.01em;
        white-space: nowrap;
      }
      .bulk-sel-badge .app-icon { opacity: 0.85; }

      .bulk-bar-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }

      .bulk-status { width: 180px; }
      .bulk-location { width: 190px; }
      .bulk-bar .field { padding: 7px 10px; font-size: 13px; height: 38px; }

      .bulk-clear-btn {
        font-size: 13px;
        padding: 0 12px;
        height: 38px;
        color: #64748b;
      }
      .bulk-clear-btn:hover { color: var(--navy); }

      /* ── Selected row highlight ── */
      .picked-row td { background: #fdf8e1 !important; border-color: #f0e09a !important; }
      .picked-row:hover td { background: #fbf3cc !important; }

      /* ── Selection mode: cursor pointer on rows ── */
      tr.selectable-row { cursor: pointer; }

      /* form */
      .form-grid { display: grid; gap: 16px; }
      .badge-auto-doc {
        display: inline-flex;
        align-items: center;
        margin-left: 8px;
        padding: 2px 8px;
        font-size: 11px;
        font-weight: 600;
        border-radius: var(--radius-full);
        background: var(--green-surface);
        color: var(--green-800);
        border: 1px solid var(--green-border);
        text-transform: none;
      }
      .doc-input-wrap {
        position: relative;
        display: flex;
        align-items: center;
      }
      .field.is-auto {
        background: #f8fafc;
        color: var(--navy);
        font-family: var(--font-mono);
        font-weight: 700;
        letter-spacing: 0.02em;
        cursor: default;
      }
      .btn-doc-refresh {
        position: absolute;
        right: 8px;
        background: #ffffff;
        border: 1px solid var(--border);
        border-radius: 6px;
        width: 26px;
        height: 26px;
        display: grid;
        place-items: center;
        cursor: pointer;
        color: var(--muted);
        transition: all 0.15s ease;
      }
      .btn-doc-refresh:hover {
        color: var(--navy);
        border-color: var(--border-strong);
        background: #f1f5f9;
      }
      .field-hint {
        display: block;
        margin-top: 4px;
        font-size: 11.5px;
        color: var(--muted);
      }
      .fg-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
      .field-locked { background: #f4f1e9; color: #5a6470; cursor: not-allowed; }
      .form-error {
        font-size: 13px;
        color: var(--red);
        background: #fdeeee;
        border: 1px solid #f2cfcf;
        border-radius: 9px;
        padding: 9px 12px;
      }

      /* ── Form Cards Grid (Consistent with Details Modal) ── */
      .form-cards-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 13px;
      }
      .form-card {
        background: #f8fafc;
        border: 1px solid #eef2f6;
        border-radius: 12px;
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 7px;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      .form-card:focus-within {
        border-color: #cbd5e1;
        background: #ffffff;
      }
      .form-card-label {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 12px;
        font-weight: 600;
        color: #475569;
        margin-bottom: 2px;
      }
      .form-card-label .lbl-left {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .form-card-label .lbl-left .app-icon {
        color: #12332b;
      }
      .form-card-label .lbl-req {
        color: var(--red);
        margin-left: 2px;
        font-weight: 700;
      }
      .badge-locked-doc {
        font-size: 10.5px;
        color: #64748b;
        background: #e2e8f0;
        padding: 1px 7px;
        border-radius: 12px;
        font-weight: 600;
      }
      .form-card-input {
        width: 100%;
        height: 40px;
        border-radius: 8px;
        border: 1px solid #d8e0e9;
        background: #ffffff;
        font-size: 13.5px;
        color: #0f172a;
        padding: 0 12px;
        font-family: inherit;
        transition: all 0.15s ease;
        box-sizing: border-box;
        /* Tabular numerals for clean number input (dates, doc numbers) */
        font-variant-numeric: tabular-nums;
      }
      select.form-card-input {
        padding-right: 28px;
      }
      .form-card-input:focus {
        border-color: #12332b;
        outline: none;
        box-shadow: 0 0 0 3px rgba(18, 51, 43, 0.12);
      }
      .form-card-input.invalid {
        border-color: var(--red);
        background: #fffafa;
      }
      .form-card-input.field-locked {
        background: #f1f5f9;
        color: #64748b;
        cursor: not-allowed;
      }
      .btn-form-cancel {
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
      .btn-form-cancel:hover {
        background: #f8fafc;
        border-color: #9ca3af;
        color: #1e293b;
      }
      .btn-form-save {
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
      .btn-form-save:hover {
        background: #0d2720;
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(18, 51, 43, 0.35);
      }

      /* ── Sample UI: Notarization Record Details Modal ── */
      .rd-modal-header {
        position: relative;
        background: linear-gradient(135deg, #10382c 0%, #0d2e24 100%);
        padding: 16px 22px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 2px solid rgba(201, 165, 68, 0.4);
        overflow: hidden;
      }
      .rd-header-swoosh {
        position: absolute;
        right: 46px;
        top: -6px;
        width: 190px;
        height: 85px;
        pointer-events: none;
      }
      .rd-header-left {
        display: flex;
        align-items: center;
        position: relative;
        z-index: 2;
      }
      .rd-scales-logo {
        width: 44px;
        height: 44px;
        flex: none;
      }
      .rd-header-divider {
        width: 1px;
        height: 36px;
        background: rgba(213, 174, 79, 0.4);
        margin: 0 14px;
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
        color: rgba(255, 255, 255, 0.80);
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
      .rd-hero-docno {
        /* Use Inter (body font) for document numbers — avoids Playfair's
           decorative old-style numerals which are hard to scan at a glance */
        font-family: var(--font-body);
        font-size: 25px;
        font-weight: 800;
        color: #0f172a;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
      }
      .rd-hero-type {
        font-size: 15px;
        color: #64748b;
        font-weight: 500;
      }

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
      .rd-status-pill.st-submission {
        background: #fef3c7;
        color: #92400e;
        border: 1px solid #fde68a;
      }
      .rd-status-pill.st-submitted {
        background: #ecfdf5;
        color: #065f46;
        border: 1px solid #a7f3d0;
      }
      .rd-status-pill.st-office {
        background: #eff6ff;
        color: #1e40af;
        border: 1px solid #bfdbfe;
      }

      /* 6 Info Cards Grid */
      .form-cards-grid, .rd-cards-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-top: 18px;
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
      .rd-card-icon {
        width: 32px;
        height: 32px;
        display: grid;
        place-items: center;
        color: #1e293b;
        flex: none;
      }
      .status-badge-icon {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: #12332b;
        color: #ffffff;
      }
      .status-badge-icon.st-submission {
        background: #12332b;
        color: #ffffff;
      }
      .status-badge-icon.st-submitted {
        background: #059669;
        color: #ffffff;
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
      }
      .rd-card-value {
        font-size: 14px;
        color: #0f172a;
        font-weight: 700;
        word-break: break-word;
        /* Tabular-nums ensures digits (dates, contact numbers, doc numbers)
           align cleanly and render with equal-width numeral slots */
        font-variant-numeric: tabular-nums;
      }
      .rd-card-status-wrap {
        margin-top: 2px;
      }
      .rd-status-pill.inline {
        padding: 3px 11px;
        font-size: 11.5px;
      }
      .rd-card-muted-italic {
        font-size: 12.5px;
        color: #64748b;
        font-style: italic;
      }

      /* Modal Footer: Decorative wave & buttons */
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
      .btn-rd-delete {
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
      .btn-rd-delete:hover {
        background: #991b1b;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(185, 28, 28, 0.28);
      }
      .btn-rd-edit {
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
      .btn-rd-edit:hover {
        background: #0d2720;
        transform: translateY(-1px);
        box-shadow: 0 4px 10px rgba(18, 51, 43, 0.35);
      }

      @media (max-width: 640px) {
        .rd-cards-grid {
          grid-template-columns: 1fr;
        }
        .rd-hero-docno {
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
        .btn-rd-delete, .btn-rd-edit {
          width: 100%;
          justify-content: center;
        }
      }

      .del-text { font-size: 14.5px; color: #3f4954; line-height: 1.6; }

      @media (max-width: 720px) {
        .fg-pair { grid-template-columns: 1fr; }
      }
    `,
  ],
})
export class Records implements OnInit {
  rec = inject(RecordsService);
  private activity = inject(ActivityLogService);
  private dts = inject(DocTypesService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  auth = inject(AuthService);

  /** All statuses — kept for the filter so legacy "In Office" records stay visible. */
  statuses = STATUSES;
  /** Only the two statuses allowed on record forms and bulk updates. */
  formStatuses = FORM_STATUSES;
  locations = LOCATIONS;
  typeNames = this.dts.names();

  search = '';
  page = 1;
  pageSize = 8;

  fApplied = false;
  fType = '';
  fStatus = '';
  fTypeDraft = '';
  fStatusDraft = '';

  filterOpen = false;
  viewRec: NotarizationRecord | null = null;
  delRec: NotarizationRecord | null = null;

  formOpen = false;
  submitted = false;
  form: RecordForm = this.emptyForm();

  /** Bulk selection mode — false by default; enabled by clicking "Select" button */
  selectionMode = false;

  /** Selected record IDs and optional bulk status/location changes. */
  selected: number[] = [];
  bulkStatus: RecordStatus | '' = '';
  bulkLocation = '';
  bulkDeleteOpen = false;

  toast = signal<string | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    if (params.get('new') === '1') {
      this.openAdd();
    } else if (params.get('edit')) {
      const id = Number(params.get('edit'));
      const r = this.rec.byId(id);
      if (r) this.openEdit(r);
    }
    // clear url params so refresh doesn't re-open
    if (params.get('new') || params.get('edit')) {
      this.router.navigate([], { relativeTo: this.route, queryParams: {}, replaceUrl: true });
    }
  }

  emptyForm(): RecordForm {
    const today = new Date();
    const iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    return {
      id: null,
      documentNo: this.rec.nextDocumentNo(),
      type: '',
      clientName: '',
      dateNotarized: iso,
      status: 'For Submission',
      location: locationFor('For Submission'), // → Palasan Law Office
    };
  }

  locationFor(status: string, current = ''): string {
    return locationFor(status as RecordStatus, current);
  }

  get formValid(): boolean {
    return !!(this.form.documentNo.trim() && this.form.type && this.form.clientName.trim() && this.form.dateNotarized);
  }

  
get hasDuplicateDocumentNo(): boolean {
  const documentNo = this.form.documentNo.trim().toLowerCase();

  if (!documentNo) return false;

  return this.rec.list().some(
    (r) =>
      r.documentNo.trim().toLowerCase() === documentNo &&
      r.id !== this.form.id
  );
}


  fmt(iso: string): string {
    return fmtDate(iso);
  }

  

filteredRows(): NotarizationRecord[] {
  const q = this.search.trim().toLowerCase();

  return this.rec.list().filter((r) => {
    const text = [
      r.documentNo,
      r.clientName,
      r.type,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return (
      text.includes(q) &&
      (!this.fType || r.type === this.fType) &&
      (!this.fStatus || r.status === this.fStatus)
    );
  });
}



onSearchInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  this.search = input.value;
  this.page = 1;
}


  get pagedRows(): NotarizationRecord[] {
    const rows = this.filteredRows();
    const pc = this.pageCount;
    const p = Math.min(Math.max(1, this.page), pc);
    return rows.slice((p - 1) * this.pageSize, p * this.pageSize);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.filteredRows().length / this.pageSize));
  }

  get pageCountList(): number[] {
    return Array.from({ length: this.pageCount }, (_, i) => i + 1);
  }

  get clampedPage(): number {
    return Math.min(Math.max(1, this.page), this.pageCount);
  }

  get countText(): string {
    const rows = this.filteredRows();
    const total = rows.length;
    if (total === 0) return 'Showing 0–0 of 0 records';
    const start = (this.clampedPage - 1) * this.pageSize + 1;
    const end = Math.min(this.clampedPage * this.pageSize, total);
    return `Showing ${start}–${end} of ${total} records`;
  }

  go(p: number): void {
    this.page = Math.min(Math.max(1, p), this.pageCount);
  }

  // ----- modals -----
  get currentYear(): number {
    return new Date().getFullYear();
  }

  openAdd(): void {
    this.form = this.emptyForm();
    this.form.documentNo = this.rec.nextDocumentNo();
    this.submitted = false;
    this.formOpen = true;

    // Refresh from database in background to avoid any stale sequence
    this.rec.syncFromSupabase().then(() => {
      if (this.formOpen && !this.form.id) {
        this.form.documentNo = this.rec.nextDocumentNo();
      }
    });
  }

  regenerateDocNo(): void {
    this.form.documentNo = this.rec.nextDocumentNo();
    this.showToast('Document number refreshed: ' + this.form.documentNo);
  }

  openEdit(r: NotarizationRecord): void {
    this.form = { ...r };
    this.submitted = false;
    this.formOpen = true;
  }

  closeForm(): void {
    this.formOpen = false;
  }

  saveForm(): void {
    this.submitted = true;

    if (!this.form.id) {
      if (!this.form.documentNo.trim() || this.hasDuplicateDocumentNo) {
        this.form.documentNo = this.rec.nextDocumentNo();
      }
    } else {
      if (this.hasDuplicateDocumentNo) {
        this.showToast('Document number already exists. Please use a different number.', true);
        return;
      }
    }

    if (!this.formValid) return;

    const { id, ...rest } = this.form;
    rest.location = locationFor(rest.status, rest.location);
    if (id) {
      this.rec.update(id, rest);
      this.activity.log('Updated a notarization record', 'Updated record ' + rest.documentNo + ' · ' + rest.type + ' (' + rest.clientName + ')');
      this.showToast('Record updated.');
    } else {
      const added = this.rec.add(rest);
      this.activity.log('Added a new notarization record', 'Document No: ' + added.documentNo + ' · ' + added.type + ' (' + added.clientName + ')');
      this.page = 1;
      this.showToast('New record added (' + added.documentNo + ').');
    }
    this.formOpen = false;
  }

  onRowClick(r: NotarizationRecord, event: MouseEvent): void {
    if (this.selectionMode) {
      this.toggleRowClick(r.id, event);
      return;
    }
    this.openView(r);
  }

  statusClass(s: RecordStatus | string): string {
    if (s === 'Submitted') return 'st-submitted';
    if (s === 'For Submission') return 'st-submission';
    return 'st-office';
  }

  editFromView(r: NotarizationRecord): void {
    this.viewRec = null;
    this.openEdit(r);
  }

  deleteFromView(r: NotarizationRecord): void {
    this.viewRec = null;
    this.openDelete(r);
  }

  openView(r: NotarizationRecord): void {
    this.viewRec = r;
  }

  openFilter(): void {
    this.fTypeDraft = this.fType;
    this.fStatusDraft = this.fStatus;
    this.filterOpen = true;
  }

  applyFilter(): void {
    this.fType = this.fTypeDraft;
    this.fStatus = this.fStatusDraft;
    this.fApplied = !!(this.fType || this.fStatus);
    this.page = 1;
    this.filterOpen = false;
  }

  clearFilter(): void {
    this.fTypeDraft = '';
    this.fStatusDraft = '';
    this.fType = '';
    this.fStatus = '';
    this.fApplied = false;
    this.page = 1;
    this.filterOpen = false;
  }

  // ----- selection & bulk update (Document Status & Location management) -----
  get allPageSelected(): boolean {
    const rows = this.pagedRows;
    return rows.length > 0 && rows.every((r) => this.selected.includes(r.id));
  }

  get somePageSelected(): boolean {
    const rows = this.pagedRows;
    return rows.length > 0 && rows.some((r) => this.selected.includes(r.id)) && !this.allPageSelected;
  }

  toggleRow(checked: boolean, id: number): void {
    if (checked) {
      if (!this.selected.includes(id)) {
        this.selected = [...this.selected, id];
      }
    } else {
      this.selected = this.selected.filter((x) => x !== id);
    }
  }


  
testCheckbox(id: number, event: MouseEvent): void {
  console.log('Angular checkbox handler:', id);

  const checkbox = event.target as HTMLInputElement;
  this.toggleRow(checkbox.checked, id);
}

  /** Select-all applies to the records currently displayed on this page. */
  toggleAllPage(checked: boolean): void {
    const ids = this.pagedRows.map((r) => r.id);
    this.selected = checked ? [...new Set([...this.selected, ...ids])] : this.selected.filter((id) => !ids.includes(id));
  }

  /** Enter bulk selection mode. */
  enterSelectionMode(): void {
    this.selectionMode = true;
    this.selected = [];
    this.bulkStatus = '';
    this.bulkLocation = '';
  }

  /** Exit bulk selection mode and reset everything. */
  exitSelectionMode(): void {
    this.selectionMode = false;
    this.selected = [];
    this.bulkStatus = '';
    this.bulkLocation = '';
  }

  /** Toggle a row when the whole row is clicked in selection mode. */
  toggleRowClick(id: number, event: MouseEvent): void {
    // Don't interfere with action buttons / dropdowns inside the row
    const target = event.target as HTMLElement;
    if (target.closest('button, select, a, input')) return;
    this.toggleRow(!this.selected.includes(id), id);
  }

  clearSelection(): void {
    this.selected = [];
    this.bulkStatus = '';
    this.bulkLocation = '';
  }

  openBulkDelete(): void {
    if (this.selected.length === 0) {
      this.showToast('Select at least one record first.', true);
      return;
    }
    this.bulkDeleteOpen = true;
  }

  confirmBulkDelete(): void {
    if (this.selected.length === 0) {
      this.bulkDeleteOpen = false;
      return;
    }
    const ids = [...this.selected];
    ids.forEach((id) => this.rec.remove(id));
    this.bulkDeleteOpen = false;
    this.clearSelection();
    this.showToast(`${ids.length} record${ids.length === 1 ? '' : 's'} deleted.`);
    if (this.clampedPage > this.pageCount) this.page = this.pageCount;
  }

  /** Status choices for a row: legacy rows keep their current value selectable. */
  rowStatuses(r: NotarizationRecord): RecordStatus[] {
    return r.status === 'In Office' ? ['In Office', ...this.formStatuses] : this.formStatuses;
  }

  /** Location follows status for the two main statuses. */
  locationLocked(r: NotarizationRecord): boolean {
    return FORM_STATUSES.includes(r.status);
  }

  /** One-row status change — location is re-assigned automatically. */
  setStatus(r: NotarizationRecord, v: RecordStatus): void {
    this.rec.update(r.id, { status: v, location: locationFor(v, r.location) });
    this.showToast(`Status updated — moved to ${locationFor(v, r.location)}.`);
  }

  setLocation(r: NotarizationRecord, v: string): void {
    this.rec.update(r.id, { location: v });
    this.showToast('Location updated.');
  }

  /** Bulk-update selected records. A status change determines location automatically. */
  applyBulk(): void {
    if (this.selected.length === 0) {
      this.showToast('Select at least one record first.', true);
      return;
    }
    if (!this.bulkStatus && !this.bulkLocation) {
      this.showToast('Choose a status or location to update.', true);
      return;
    }

    const ids = [...this.selected];

    if (this.bulkStatus) {
      const nextLocation = locationFor(this.bulkStatus);
      this.rec.bulkUpdate(ids, { status: this.bulkStatus, location: nextLocation });
      this.showToast(`${ids.length} record${ids.length === 1 ? '' : 's'} updated — status: ${this.bulkStatus}; location: ${nextLocation}.`);
    } else {
      this.rec.bulkUpdate(ids, { location: this.bulkLocation });
      this.showToast(`${ids.length} record${ids.length === 1 ? '' : 's'} updated — location: ${this.bulkLocation}.`);
    }

    this.clearSelection();
  }

  openDelete(r: NotarizationRecord): void {
    this.delRec = r;
  }

  confirmDelete(): void {
    if (!this.delRec) return;
    this.rec.remove(this.delRec.id);
    this.selected = this.selected.filter((id) => id !== this.delRec!.id);
    this.delRec = null;
    this.showToast('Record deleted.');
    if (this.clampedPage > this.pageCount) this.page = this.pageCount;
  }

  private showToast(msg: string, isError = false): void {
    this.toast.set(isError ? '⚠ ' + msg : msg);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(null), 2600);
  }
}
