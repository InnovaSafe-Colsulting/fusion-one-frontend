import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommissionsService, CommissionRule, EmployeeCommission } from '../../services/commissions.service';
import { StaffRolesService, StaffRole } from '../../services/staff-roles.service';

@Component({
  selector: 'app-commissions-tab',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './commissions-tab.component.html',
  styleUrl: './commissions-tab.component.scss',
})
export class CommissionsTabComponent implements OnInit {
  private svc = inject(CommissionsService);
  private fb  = inject(FormBuilder);

  commissions         = signal<CommissionRule[]>([]);
  positions           = signal<StaffRole[]>([]);
  commissionTypes     = signal<string[]>([]);
  employeeCommissions = signal<EmployeeCommission[]>([]);
  loading             = signal(true);
  loadingEc           = signal(true);
  saving              = signal(false);
  showModal           = signal(false);
  editingId           = signal<number | null>(null);
  toDelete            = signal<CommissionRule | null>(null);
  toast               = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors        = signal<Record<string, string[]>>({});
  private toastTimer: any;

  form = this.fb.group({
    position_id: [null as number | null],
    name:        ['', Validators.required],
    type:        ['', Validators.required],
    value:       [0, Validators.required],
    status:      ['active'],
  });

  private rolesSvc = inject(StaffRolesService);

  ngOnInit(): void {
    this.load();
    this.svc.getTypes().subscribe({ next: types => this.commissionTypes.set(types) });
    this.loadEmployeeCommissions();
    this.rolesSvc.getAll().subscribe({ next: list => this.positions.set(list) });
  }

  load(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.commissions.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  loadEmployeeCommissions(): void {
    this.loadingEc.set(true);
    this.svc.getEmployeeCommissions().subscribe({
      next: list => { this.employeeCommissions.set(list); this.loadingEc.set(false); },
      error: ()   => this.loadingEc.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ status: 'active', value: 0 });
    this.showModal.set(true);
  }

  openEdit(c: CommissionRule): void {
    this.editingId.set(c.id);
    this.serverErrors.set({});
    this.form.patchValue({ position_id: c.position_id, name: c.name, type: c.type, value: +c.value, status: c.status });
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
      next: () => { this.load(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Comisión actualizada' : 'Comisión creada', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  toggleStatus(c: CommissionRule): void {
    this.svc.toggleStatus(c.id).subscribe({
      next: updated => this.commissions.update(list => list.map(x => x.id === c.id ? { ...x, status: updated.status } : x)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(c: CommissionRule): void { this.toDelete.set(c); }
  cancelDelete(): void               { this.toDelete.set(null); }

  doDelete(): void {
    const c = this.toDelete();
    if (!c) return;
    this.svc.delete(c.id).subscribe({
      next: () => { this.commissions.update(list => list.filter(x => x.id !== c.id)); this.toDelete.set(null); this.showToast('Comisión eliminada', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  toggleEcStatus(ec: EmployeeCommission): void {
    this.svc.toggleEmployeeCommissionStatus(ec.id).subscribe({
      next: updated => this.employeeCommissions.update(list => list.map(x => x.id === ec.id ? { ...x, status: updated.status, paid_at: updated.paid_at } : x)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  typeLabel(type: string): string {
    const map: Record<string, string> = { percentage: 'Porcentaje', fixed_per_order: 'Fijo por orden' };
    return map[type] ?? type;
  }

  formatValue(type: string, value: string | number | null): string {
    if (value === null || value === undefined) return '—';
    if (type === 'percentage') return `${+value}%`;
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+value);
  }

  formatCurrency(val: string | number | null): string {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val);
  }

  formatDate(val: string | null): string {
    if (!val) return '—';
    return new Date(val).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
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
