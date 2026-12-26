import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EmployeesService, Employee } from '../../services/employees.service';
import { StaffRolesService, StaffRole } from '../../services/staff-roles.service';

export const DOCUMENT_TYPES = ['CC', 'CE', 'NIT', 'Pasaporte', 'TI'];

@Component({
  selector: 'app-employees-tab',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './employees-tab.component.html',
  styleUrl: './employees-tab.component.scss',
})
export class EmployeesTabComponent implements OnInit {
  private svc = inject(EmployeesService);
  private fb  = inject(FormBuilder);

  employees    = signal<Employee[]>([]);
  positions    = signal<StaffRole[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<Employee | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  private toastTimer: any;

  readonly docTypes = DOCUMENT_TYPES;

  form = this.fb.group({
    first_name:      ['', Validators.required],
    last_name:       ['', Validators.required],
    document_type:   ['CC', Validators.required],
    document_number: ['', Validators.required],
    position_id:     [null as number | null],
    phone:           [''],
    email:           ['', Validators.email],
    hire_date:       [''],
    status:          ['active'],
  });

  private rolesSvc = inject(StaffRolesService);

  showRoleModal = signal(false);
  roleSaving    = signal(false);
  roleServerErrors = signal<Record<string, string[]>>({});

  roleForm = this.fb.group({
    name:        ['', Validators.required],
    description: [''],
  });

  ngOnInit(): void {
    this.load();
    this.loadPositions();
  }

  loadPositions(): void {
    this.rolesSvc.getAll().subscribe({ next: list => this.positions.set(list) });
  }

  openRoleModal(): void {
    this.roleForm.reset();
    this.roleServerErrors.set({});
    this.showRoleModal.set(true);
  }

  closeRoleModal(): void { this.showRoleModal.set(false); }

  saveRole(): void {
    if (this.roleForm.invalid) { this.roleForm.markAllAsTouched(); return; }
    this.roleSaving.set(true);
    this.roleServerErrors.set({});
    const body = { ...this.roleForm.getRawValue(), status: 'active' } as any;
    this.rolesSvc.create(body).subscribe({
      next: (created) => {
        this.loadPositions();
        this.form.patchValue({ position_id: created.id });
        this.showRoleModal.set(false);
        this.roleSaving.set(false);
        this.showToast('Rol creado', 'success');
      },
      error: (err: any) => {
        if (err?.status === 422) this.roleServerErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al crear rol', 'error');
        this.roleSaving.set(false);
      },
    });
  }

  roleFieldError(field: string): string | null {
    const ctrl = this.roleForm.get(field);
    if (ctrl?.invalid && ctrl?.touched && ctrl.errors?.['required']) return 'Requerido';
    return this.roleServerErrors()[field]?.[0] ?? null;
  }

  load(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.employees.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ document_type: 'CC', status: 'active', position_id: null });
    this.form.get('document_number')?.enable();
    this.showModal.set(true);
  }

  openEdit(emp: Employee): void {
    this.editingId.set(emp.id);
    this.serverErrors.set({});
    this.form.patchValue({
      first_name: emp.first_name, last_name: emp.last_name,
      document_type: emp.document_type, document_number: emp.document_number,
      phone: emp.phone ?? '', email: emp.email ?? '',
      hire_date: emp.hire_date ?? '', status: emp.status,
    });
    this.form.get('document_number')?.disable();
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.form.getRawValue() as any;
    const id  = this.editingId();
    const req$ = id
      ? this.svc.update(id, { first_name: raw.first_name, last_name: raw.last_name, phone: raw.phone, email: raw.email, hire_date: raw.hire_date, status: raw.status })
      : this.svc.create(raw);
    req$.subscribe({
      next: () => { this.load(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Empleado actualizado' : 'Empleado creado', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  toggleStatus(emp: Employee): void {
    this.svc.toggleStatus(emp.id).subscribe({
      next: updated => this.employees.update(list => list.map(e => e.id === emp.id ? { ...e, status: updated.status } : e)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(emp: Employee): void { this.toDelete.set(emp); }
  cancelDelete(): void               { this.toDelete.set(null); }

  doDelete(): void {
    const emp = this.toDelete();
    if (!emp) return;
    this.svc.delete(emp.id).subscribe({
      next: () => { this.employees.update(list => list.filter(e => e.id !== emp.id)); this.toDelete.set(null); this.showToast('Empleado eliminado', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  fieldError(field: string): string | null {
    const ctrl = this.form.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Requerido';
      if (ctrl.errors?.['email'])    return 'Correo inválido';
    }
    return this.serverErrors()[field]?.[0] ?? null;
  }

  positionNames(emp: Employee): string {
    return emp.positions?.map(p => p.name).join(', ') || '—';
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }
}
