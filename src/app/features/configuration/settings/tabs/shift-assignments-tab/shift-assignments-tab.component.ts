import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ShiftAssignmentsService, ShiftAssignment } from './shift-assignments.service';
import { EmployeesService, Employee } from '../../../../staff/services/employees.service';
import { ShiftsService, Shift } from '../../../../staff/services/shifts.service';

@Component({
  selector: 'app-shift-assignments-tab',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './shift-assignments-tab.component.html',
  styleUrl: './shift-assignments-tab.component.scss',
})
export class ShiftAssignmentsTabComponent implements OnInit {
  private svc     = inject(ShiftAssignmentsService);
  private empSvc  = inject(EmployeesService);
  private shiftSvc = inject(ShiftsService);
  private fb      = inject(FormBuilder);

  assignments  = signal<ShiftAssignment[]>([]);
  employees    = signal<Employee[]>([]);
  shifts       = signal<Shift[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<ShiftAssignment | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  // Bloqueo si no hay empleados o turnos
  isBlocked = computed(() => this.employees().length === 0 || this.shifts().length === 0);

  // Cargo autocomplete al seleccionar empleado
  selectedPositionName = signal<string>('—');

  form = this.fb.group({
    employee_id: [null as number | null, Validators.required],
    position_id: [null as number | null],
    shift_id:    [null as number | null, Validators.required],
    status:      ['active' as 'active' | 'inactive'],
  });

  ngOnInit(): void {
    this.loadAll();
    this.form.get('employee_id')!.valueChanges.subscribe(empId => {
      if (!empId) { this.selectedPositionName.set('—'); this.form.patchValue({ position_id: null }); return; }
      const emp = this.employees().find(e => e.id === +empId);
      const pos = emp?.positions?.[0] ?? null;
      this.selectedPositionName.set(pos?.name ?? '—');
      this.form.patchValue({ position_id: pos?.id ?? null });
    });
  }

  private loadAll(): void {
    this.loading.set(true);
    forkJoin({
      assignments: this.svc.getAll(),
      employees:   this.empSvc.getAll(),
      shifts:      this.shiftSvc.getAll(),
    }).subscribe({
      next: ({ assignments, employees, shifts }) => {
        this.assignments.set(assignments);
        this.employees.set(employees.filter(e => e.status === 'active'));
        this.shifts.set(shifts);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  openCreate(): void {
    if (this.isBlocked()) return;
    this.editingId.set(null);
    this.serverErrors.set({});
    this.selectedPositionName.set('—');
    this.form.reset({ employee_id: null, position_id: null, shift_id: null, status: 'active' });
    this.showModal.set(true);
  }

  openEdit(a: ShiftAssignment): void {
    this.editingId.set(a.id);
    this.serverErrors.set({});
    const pos = a.employee?.positions?.[0] ?? null;
    this.selectedPositionName.set(pos?.name ?? '—');
    this.form.patchValue({
      employee_id: a.employee_id,
      position_id: pos?.id ?? null,
      shift_id:    a.id,
      status:      a.status,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.form.getRawValue();
    const body = {
      branch_id:   this.svc.branchId,
      employee_id: raw.employee_id!,
      position_id: raw.position_id ?? null,
      shift_id:    raw.shift_id!,
      status:      raw.status as 'active' | 'inactive',
    };
    const id   = this.editingId();
    const req$ = id ? this.svc.update(id, body) : this.svc.create(body);
    req$.subscribe({
      next: () => {
        this.loadAll();
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Asignación actualizada' : 'Asignación creada', 'success');
      },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  confirmDelete(a: ShiftAssignment): void { this.toDelete.set(a); }
  cancelDelete(): void                    { this.toDelete.set(null); }

  doDelete(): void {
    const a = this.toDelete();
    if (!a) return;
    this.svc.delete(a.id).subscribe({
      next: () => {
        this.assignments.update(list => list.filter(x => x.id !== a.id));
        this.toDelete.set(null);
        this.showToast('Asignación eliminada', 'success');
      },
      error: (err: any) => {
        this.toDelete.set(null);
        this.showToast(err?.error?.message ?? 'Error al eliminar', 'error');
      },
    });
  }

  empName(a: ShiftAssignment): string {
    return a.employee ? `${a.employee.first_name} ${a.employee.last_name}` : `#${a.employee_id}`;
  }

  positionName(a: ShiftAssignment): string {
    return a.employee?.positions?.[0]?.name ?? '—';
  }

  shiftLabel(a: ShiftAssignment): string {
    const name  = (a as any).schedule?.name ?? '';
    const start = a.starts_at?.slice(11, 16) ?? '';
    const end   = a.ends_at?.slice(11, 16) ?? '';
    return name ? `${name} (${start} - ${end})` : `${start} - ${end}`;
  }

  shiftOptionLabel(s: Shift): string {
    const name  = s.schedule?.name ?? '';
    const start = s.starts_at?.slice(11, 16) ?? '';
    const end   = s.ends_at?.slice(11, 16) ?? '';
    return name ? `${name} (${start} - ${end})` : `${start} - ${end}`;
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
