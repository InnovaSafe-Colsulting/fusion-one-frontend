import { Component, inject, signal, computed, OnInit, input } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ShiftsService, Shift, ShiftStatus } from '../../services/shifts.service';
import { SchedulesService, Schedule } from '../../services/schedules.service';
import { Employee } from '../../services/employees.service';

@Component({
  selector: 'app-shifts-tab',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './shifts-tab.component.html',
  styleUrl: './shifts-tab.component.scss',
})
export class ShiftsTabComponent implements OnInit {
  private svc          = inject(ShiftsService);
  private schedulesSvc = inject(SchedulesService);
  private fb           = inject(FormBuilder);

  employees = input<Employee[]>([]);

  shifts       = signal<Shift[]>([]);
  schedules    = signal<Schedule[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<Shift | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  private toastTimer: any;

  canCreate    = computed(() => this.employees().length > 0);
  timeRangeError = signal<string | null>(null);
  formValid    = signal(false);
  canSave      = computed(() => this.formValid() && !this.timeRangeError());

  validateTimeRange(): void {
    const scheduleId = this.form.get('schedule_id')?.value;
    const startsAt   = this.form.get('starts_at')?.value;
    const endsAt     = this.form.get('ends_at')?.value;

    if (!scheduleId || !startsAt || !endsAt) { this.timeRangeError.set(null); return; }

    const sch = this.schedules().find(s => s.id === +scheduleId);
    if (!sch) { this.timeRangeError.set(null); return; }

    const toMin = (t: string) => { const [h, m] = t.slice(0, 5).split(':').map(Number); return h * 60 + m; };
    const start = toMin(startsAt);
    const end   = toMin(endsAt);
    const schStart = toMin(sch.start_time);
    const schEnd   = toMin(sch.end_time);

    if (start < schStart) {
      this.timeRangeError.set(`Inicio no puede ser antes de las ${sch.start_time.slice(0,5)}`);
    } else if (end > schEnd) {
      this.timeRangeError.set(`Fin no puede ser después de las ${sch.end_time.slice(0,5)}`);
    } else if (end <= start) {
      this.timeRangeError.set('La hora de fin debe ser mayor a la hora de inicio');
    } else {
      this.timeRangeError.set(null);
    }
  }

  readonly statusOptions: { value: ShiftStatus; label: string }[] = [
    { value: 'scheduled',  label: 'Programado' },
    { value: 'active',     label: 'Activo'      },
    { value: 'completed',  label: 'Completado'  },
    { value: 'cancelled',  label: 'Cancelado'   },
  ];

  form = this.fb.group({
    employee_id: [null as number | null, Validators.required],
    schedule_id: [null as number | null, Validators.required],
    starts_at:   ['', Validators.required],
    ends_at:     ['', Validators.required],
    status:      ['scheduled' as ShiftStatus],
  });

  ngOnInit(): void {
    this.load();
    this.schedulesSvc.getAll().subscribe({ next: list => this.schedules.set(list) });
    this.form.statusChanges.subscribe(() => this.formValid.set(this.form.valid));
    ['starts_at', 'ends_at', 'schedule_id'].forEach(field =>
      this.form.get(field)!.valueChanges.subscribe(() => this.validateTimeRange())
    );
  }

  load(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.shifts.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.timeRangeError.set(null);
    this.form.reset({ status: 'scheduled' });
    this.formValid.set(false);
    this.showModal.set(true);
  }

  openEdit(shift: Shift): void {
    this.editingId.set(shift.id);
    this.serverErrors.set({});
    this.timeRangeError.set(null);
    this.formValid.set(true);
    this.form.patchValue({
      employee_id: shift.employee_id,
      schedule_id: shift.schedule_id,
      starts_at:   shift.starts_at?.slice(11, 16) ?? '',
      ends_at:     shift.ends_at?.slice(11, 16) ?? '',
      status:      shift.status,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue() as any;
    const today = new Date().toISOString().slice(0, 10);
    const body = {
      ...raw,
      starts_at: `${today}T${raw.starts_at}:00`,
      ends_at:   `${today}T${raw.ends_at}:00`,
    };
    const id   = this.editingId();
    const req$ = id ? this.svc.update(id, body) : this.svc.create(body);
    req$.subscribe({
      next: () => { this.load(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Turno actualizado' : 'Turno creado', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  patchStatus(shift: Shift, status: ShiftStatus): void {
    this.svc.patchStatus(shift.id, status).subscribe({
      next: updated => this.shifts.update(list => list.map(s => s.id === shift.id ? { ...s, status: updated.status } : s)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(shift: Shift): void { this.toDelete.set(shift); }
  cancelDelete(): void              { this.toDelete.set(null); }

  doDelete(): void {
    const shift = this.toDelete();
    if (!shift) return;
    this.svc.delete(shift.id).subscribe({
      next: () => { this.shifts.update(list => list.filter(s => s.id !== shift.id)); this.toDelete.set(null); this.showToast('Turno eliminado', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  employeeName(id: number): string {
    const emp = this.employees().find(e => e.id === id);
    return emp ? `${emp.first_name} ${emp.last_name}` : `#${id}`;
  }

  statusLabel(status: ShiftStatus): string {
    return this.statusOptions.find(o => o.value === status)?.label ?? status;
  }

  statusClass(status: ShiftStatus): string {
    const map: Record<ShiftStatus, string> = { scheduled: 'badge-btn--scheduled', active: 'badge-btn--active', completed: 'badge-btn--completed', cancelled: 'badge-btn--cancelled' };
    return map[status] ?? '';
  }

  formatDateTime(val: string): string {
    if (!val) return '—';
    return new Date(val).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  fieldError(field: string): string | null {
    const ctrl = this.form.get(field);
    if (ctrl?.invalid && ctrl?.touched && ctrl.errors?.['required']) return 'Requerido';
    return this.serverErrors()[field]?.[0] ?? null;
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }
}
