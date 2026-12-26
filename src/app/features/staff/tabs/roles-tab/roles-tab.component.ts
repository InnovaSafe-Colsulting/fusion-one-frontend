import { Component, inject, signal, OnInit, output } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StaffRolesService, StaffRole } from '../../services/staff-roles.service';

@Component({
  selector: 'app-roles-tab',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './roles-tab.component.html',
  styleUrl: './roles-tab.component.scss',
})
export class RolesTabComponent implements OnInit {
  private svc = inject(StaffRolesService);
  private fb  = inject(FormBuilder);

  rolesChanged = output<StaffRole[]>();

  roles        = signal<StaffRole[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<StaffRole | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  private toastTimer: any;

  form = this.fb.group({
    name:        ['', Validators.required],
    description: [''],
    status:      ['active'],
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.roles.set(list); this.rolesChanged.emit(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ status: 'active' });
    this.showModal.set(true);
  }

  openEdit(role: StaffRole): void {
    this.editingId.set(role.id);
    this.serverErrors.set({});
    this.form.patchValue({ name: role.name, description: role.description ?? '', status: role.status });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const body = this.form.getRawValue() as any;
    const id   = this.editingId();
    const req$ = id ? this.svc.update(id, body) : this.svc.create(body);
    req$.subscribe({
      next: () => { this.load(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Rol actualizado' : 'Rol creado', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  toggleStatus(role: StaffRole): void {
    this.svc.toggleStatus(role.id).subscribe({
      next: updated => { this.roles.update(list => list.map(r => r.id === role.id ? { ...r, status: updated.status } : r)); this.rolesChanged.emit(this.roles()); },
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(role: StaffRole): void { this.toDelete.set(role); }
  cancelDelete(): void                 { this.toDelete.set(null); }

  doDelete(): void {
    const role = this.toDelete();
    if (!role) return;
    this.svc.delete(role.id).subscribe({
      next: () => { this.roles.update(list => list.filter(r => r.id !== role.id)); this.rolesChanged.emit(this.roles()); this.toDelete.set(null); this.showToast('Rol eliminado', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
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
