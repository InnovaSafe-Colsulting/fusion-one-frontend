import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { CashService, CashRegister, CashMovement } from './cash.service';
import { BranchService } from '../../core/services/branch.service';
import { EmployeesService, Employee } from '../staff/services/employees.service';
import { TenantService } from '../../core/services/tenant.service';
import { BranchStateService } from '../../core/services/branch-state.service';
import { Branch } from '../../core/models/branch.model';

type ModalType = 'open' | 'history' | 'income' | 'withdrawal' | 'movements' | 'close' | null;

const ENTITY_OPTIONS = [
  { value: 'invoice',  label: 'Factura' },
  { value: 'purchase', label: 'Compra' },
  { value: 'other',    label: 'Otro' },
];

@Component({
  selector: 'app-cash',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './cash.component.html',
  styleUrl: './cash.component.scss',
})
export class CashComponent implements OnInit {
  private svc         = inject(CashService);
  private branchSvc   = inject(BranchService);
  private empSvc      = inject(EmployeesService);
  private tenantSvc   = inject(TenantService);
  private branchState = inject(BranchStateService);
  private fb          = inject(FormBuilder);

  activeModal   = signal<ModalType>(null);
  current       = signal<CashRegister | null>(null);
  history       = signal<CashRegister[]>([]);
  movements     = signal<CashMovement[]>([]);
  branches      = signal<Branch[]>([]);
  employees     = signal<Employee[]>([]);
  loading       = signal(true);
  saving        = signal(false);
  serverErrors  = signal<Record<string, string[]>>({});
  toast         = signal<{ message: string; type: 'success' | 'error' | 'warning' } | null>(null);
  private toastTimer: any;

  readonly entityOptions = ENTITY_OPTIONS;

  // Close modal fields (ngModel)
  closingAmount = signal<number | null>(null);
  reportEmail   = signal('');

  // Open form
  openForm = this.fb.group({
    branch_id:      [this.svc.branchId, Validators.required],
    name:           ['', Validators.required],
    code:           ['', Validators.required],
    opened_by:      [null as number | null, Validators.required],
    opening_amount: [0, [Validators.required, Validators.min(0)]],
  });

  // Movement form (income / withdrawal)
  movForm = this.fb.group({
    type:      ['income'],
    amount:    [0, [Validators.required, Validators.min(0.01)]],
    reason:    ['', Validators.required],
    entity:    [null as string | null],
    entity_id: [null as number | null],
  });

  // Computed
  isNegative = computed(() => +(this.current()?.actual_amount ?? 0) < 0);

  closeResult = signal<{ expected_amount: number | string; actual_amount: number | string; difference: number | string } | null>(null);

  totalIncome = computed(() =>
    this.movements().filter(m => m.type === 'income').reduce((s, m) => s + +m.amount, 0)
  );

  totalWithdrawal = computed(() =>
    this.movements().filter(m => m.type === 'withdrawal').reduce((s, m) => s + +m.amount, 0)
  );

  ngOnInit(): void {
    this.loadCurrent();
    this.branchSvc.getActiveBranches().subscribe({ next: list => this.branches.set(list) });
    this.loadEmployees(this.svc.branchId);
  }

  private loadCurrent(): void {
    this.loading.set(true);
    this.svc.getCurrent().subscribe({
      next: reg => {
        this.current.set(reg);
        this.loading.set(false);
        if (reg && +reg.actual_amount < 0) {
          this.showToast('⚠️ Saldo en caja es negativo', 'warning');
        }
      },
      error: () => { this.current.set(null); this.loading.set(false); },
    });
  }

  private loadEmployees(branchId: number): void {
    this.empSvc.getAll().subscribe({ next: list => this.employees.set(list) });
  }

  onBranchChange(branchId: number): void {
    this.openForm.patchValue({ branch_id: branchId, opened_by: null });
    this.loadEmployees(branchId);
  }

  // --- Modals ---
  openModal(type: ModalType): void {
    this.serverErrors.set({});
    if (type === 'open') {
      this.openForm.reset({
        branch_id:      this.svc.branchId,
        name:           '',
        code:           '',
        opened_by:      null,
        opening_amount: 0,
      });
    }
    if (type === 'income') {
      this.movForm.reset({ type: 'income', amount: 0, reason: '', entity: null, entity_id: null });
    }
    if (type === 'withdrawal') {
      this.movForm.reset({ type: 'withdrawal', amount: 0, reason: '', entity: null, entity_id: null });
    }
    if (type === 'movements') {
      const reg = this.current();
      if (reg) this.svc.getMovements(reg.id).subscribe({ next: list => this.movements.set(list) });
    }
    if (type === 'close') {
      this.closingAmount.set(null);
      this.reportEmail.set('');
      const reg = this.current();
      if (reg) this.svc.getMovements(reg.id).subscribe({ next: list => this.movements.set(list) });
    }
    if (type === 'history') {
      this.svc.getHistory().subscribe({ next: list => this.history.set(list) });
    }
    this.activeModal.set(type);
  }

  closeModal(): void { this.activeModal.set(null); }

  // --- Open cash ---
  submitOpen(skipAmount = false): void {
    if (skipAmount) this.openForm.patchValue({ opening_amount: 0 });
    if (this.openForm.invalid) { this.openForm.markAllAsTouched(); return; }
    this.saving.set(true);
    const raw = this.openForm.getRawValue();
    const body = {
      tenant_id:      this.svc.tenantId,
      branch_id:      raw.branch_id!,
      name:           raw.name!,
      code:           raw.code!,
      opened_by:      raw.opened_by!,
      opening_amount: raw.opening_amount!,
      actual_amount:  raw.opening_amount!,
      status:         'active' as const,
      opened_at:      new Date().toISOString(),
    };
    this.svc.open(body).subscribe({
      next: reg => { this.current.set(reg); this.saving.set(false); this.closeModal(); this.showToast('Caja abierta correctamente', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al abrir caja', 'error');
        this.saving.set(false);
      },
    });
  }

  // --- Movement (income / withdrawal) ---
  submitMovement(): void {
    if (this.movForm.invalid) { this.movForm.markAllAsTouched(); return; }
    const reg = this.current();
    if (!reg) return;
    this.saving.set(true);
    const raw = this.movForm.getRawValue();
    const body = {
      cash_register_id: reg.id,
      user_id:          reg.opened_by,
      type:             raw.type as 'income' | 'withdrawal',
      amount:           raw.amount!,
      reason:           raw.reason!,
      entity:           raw.entity ?? null,
      entity_id:        raw.entity_id ?? null,
    };
    this.svc.createMovement(body).subscribe({
      next: () => {
        this.saving.set(false);
        this.closeModal();
        this.showToast(raw.type === 'income' ? 'Ingreso registrado' : 'Retiro registrado', 'success');
        this.loadCurrent();
      },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al registrar movimiento', 'error');
        this.saving.set(false);
      },
    });
  }

  // --- Close cash ---
  submitClose(): void {
    const reg = this.current();
    if (!reg || !this.reportEmail()) return;
    this.saving.set(true);
    this.svc.close(reg.id, {
      actual_amount: this.closingAmount() ?? 0,
      report_email:  this.reportEmail(),
    }).subscribe({
      next: (res: any) => {
        this.closeResult.set({
          expected_amount: res.expected_amount,
          actual_amount:   res.actual_amount,
          difference:      res.difference,
        });
        this.current.set(null);
        this.saving.set(false);
        this.closeModal();
        this.showToast('Caja cerrada. Reporte enviado por correo.', 'success');
      },
      error: (err: any) => { this.showToast(err?.error?.message ?? 'Error al cerrar caja', 'error'); this.saving.set(false); },
    });
  }

  // --- Helpers ---
  empName(emp: Employee): string { return `${emp.first_name} ${emp.last_name}`; }

  movTypeLabel(type: string): string { return type === 'income' ? 'Ingreso' : 'Retiro'; }

  entityLabel(val: string | null | undefined): string {
    return this.entityOptions.find(e => e.value === val)?.label ?? val ?? '—';
  }

  formatCurrency(val: number | string): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(+val);
  }

  formatDate(val: string | null): string {
    if (!val) return '—';
    return new Date(val).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }

  fieldError(form: 'open' | 'mov', field: string): string | null {
    const ctrl = form === 'open' ? this.openForm.get(field) : this.movForm.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required']) return 'Requerido';
      if (ctrl.errors?.['min'])      return 'Debe ser mayor a 0';
    }
    return this.serverErrors()[field]?.[0] ?? null;
  }

  showToast(message: string, type: 'success' | 'error' | 'warning'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  nowString(): string {
    return new Date().toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }
}
