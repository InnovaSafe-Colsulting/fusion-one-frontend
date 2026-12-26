import { Component, inject, signal, OnInit, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SchedulesService, Schedule } from '../../services/schedules.service';

const ALL_DAYS = [
  { value: 'monday',    label: 'Lun' },
  { value: 'tuesday',   label: 'Mar' },
  { value: 'wednesday', label: 'Mié' },
  { value: 'thursday',  label: 'Jue' },
  { value: 'friday',    label: 'Vie' },
  { value: 'saturday',  label: 'Sáb' },
  { value: 'sunday',    label: 'Dom' },
];

@Component({
  selector: 'app-schedules-tab',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './schedules-tab.component.html',
  styleUrl: './schedules-tab.component.scss',
})
export class SchedulesTabComponent implements OnInit {
  private svc = inject(SchedulesService);
  private fb  = inject(FormBuilder);

  schedules    = signal<Schedule[]>([]);
  loading      = signal(true);
  schedulesCount = output<number>();
  saving       = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<Schedule | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  selectedDays = signal<string[]>([]);
  private toastTimer: any;

  readonly allDays = ALL_DAYS;

  timeRangeError = signal<string | null>(null);

  form = this.fb.group({
    name:       ['', Validators.required],
    start_time: ['', Validators.required],
    end_time:   ['', Validators.required],
    is_active:  [true],
  });

  ngOnInit(): void {
    this.load();
    ['start_time', 'end_time'].forEach(field =>
      this.form.get(field)!.valueChanges.subscribe(() => this.validateTimeRange())
    );
  }

  validateTimeRange(): void {
    const start = this.form.get('start_time')?.value;
    const end   = this.form.get('end_time')?.value;
    if (!start || !end) { this.timeRangeError.set(null); return; }
    const toMin = (t: string) => { const [h, m] = t.slice(0, 5).split(':').map(Number); return h * 60 + m; };
    this.timeRangeError.set(toMin(end) <= toMin(start) ? 'La hora de fin debe ser mayor a la hora de inicio' : null);
  }

  load(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.schedules.set(list); this.schedulesCount.emit(list.length); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.selectedDays.set([]);
    this.form.reset({ is_active: true });
    this.showModal.set(true);
  }

  openEdit(sch: Schedule): void {
    this.editingId.set(sch.id);
    this.serverErrors.set({});
    this.selectedDays.set([...(sch.days ?? [])]);
    this.form.patchValue({ name: sch.name, start_time: sch.start_time, end_time: sch.end_time, is_active: sch.status === 'active' });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  toggleDay(day: string): void {
    this.selectedDays.update(days => days.includes(day) ? days.filter(d => d !== day) : [...days, day]);
  }

  isDaySelected(day: string): boolean { return this.selectedDays().includes(day); }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const body = { ...this.form.getRawValue(), days: this.selectedDays(), status: this.form.getRawValue().is_active ? 'active' : 'inactive' } as any;
    delete body.is_active;
    const id   = this.editingId();
    const req$ = id ? this.svc.update(id, body) : this.svc.create(body);
    req$.subscribe({
      next: () => { this.load(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Horario actualizado' : 'Horario creado', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  toggleStatus(sch: Schedule): void {
    this.svc.toggleStatus(sch.id).subscribe({
      next: updated => this.schedules.update(list => list.map(s => s.id === sch.id ? { ...s, status: updated.status } : s)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(sch: Schedule): void { this.toDelete.set(sch); }
  cancelDelete(): void               { this.toDelete.set(null); }

  doDelete(): void {
    const sch = this.toDelete();
    if (!sch) return;
    this.svc.delete(sch.id).subscribe({
      next: () => { this.schedules.update(list => list.filter(s => s.id !== sch.id)); this.toDelete.set(null); this.showToast('Horario eliminado', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  formatDays(days: string[]): string {
    if (!days?.length) return '—';
    return days.map(d => ALL_DAYS.find(x => x.value === d)?.label ?? d).join(', ');
  }

  isActive(sch: Schedule): boolean { return sch.status === 'active'; }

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
