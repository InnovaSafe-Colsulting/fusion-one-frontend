import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, FormsModule, Validators } from '@angular/forms';
import { TipsService, Tip, TipBody } from './tips.service';

interface EmployeeRow {
  employee_id: number;
  name: string;
  tips: { date: string; tipId: number; amount: number }[];
  total: number;
}

interface DistributionLine {
  employee_id: number;
  name: string;
  value: number;
  computed: number;
}

@Component({
  selector: 'app-tips',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './tips.component.html',
  styleUrl: './tips.component.scss',
})
export class TipsComponent implements OnInit {
  private svc = inject(TipsService);
  private fb  = inject(FormBuilder);

  activeTab    = signal<'employees' | 'days'>('employees');
  tips         = signal<Tip[]>([]);
  invoices     = signal<{ id: number; invoice_number: number; total: string }[]>([]);
  employees    = signal<{ id: number; first_name: string; last_name: string }[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  savingDist   = signal(false);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  toDelete     = signal<Tip | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  private toastTimer: any;

  // Distribution panel
  distMode      = signal<'percentage' | 'fixed'>('percentage');
  distLines     = signal<DistributionLine[]>([]);
  distError     = signal<string | null>(null);
  showDistPanel = signal(false);
  distApplied   = signal(false);

  // Modal employee lines
  empLines         = signal<{ employee_id: number; amount: number }[]>([]);
  calculatedAmount = signal<number>(0);

  form = this.fb.group({
    invoice_id: [null as number | null, Validators.required],
    tip_type:   ['percentage' as 'percentage' | 'fixed', Validators.required],
    tip_value:  [null as number | null, [Validators.required, Validators.min(0)]],
    status:     ['pending'],
  });

  get selectedInvoiceTotal(): number {
    const id = this.form.get('invoice_id')?.value;
    if (!id) return 0;
    return +(this.invoices().find(i => i.id === +id)?.total ?? 0);
  }

  recalcAmount(): void {
    const type  = this.form.get('tip_type')?.value;
    const value = +(this.form.get('tip_value')?.value ?? 0);
    this.calculatedAmount.set(
      type === 'percentage' ? +(this.selectedInvoiceTotal * value / 100).toFixed(0) : value
    );
    const lines = this.empLines();
    if (lines.length > 0) {
      const even = +(this.calculatedAmount() / lines.length).toFixed(0);
      this.empLines.set(lines.map(l => ({ ...l, amount: even })));
    }
  }

  // Tab 1: group employee_tips by employee
  employeeRows = computed<EmployeeRow[]>(() => {
    if (this.distApplied() && this.distLines().length > 0) {
      return this.distLines().map(dl => ({
        employee_id: dl.employee_id,
        name: dl.name,
        tips: [],
        total: dl.computed,
      }));
    }
    const map = new Map<number, EmployeeRow>();
    for (const tip of this.tips()) {
      const date = tip.created_at.slice(0, 10);
      for (const et of tip.employee_tips) {
        if (!map.has(et.employee_id)) {
          map.set(et.employee_id, {
            employee_id: et.employee_id,
            name: `${et.employee.first_name} ${et.employee.last_name}`,
            tips: [],
            total: 0,
          });
        }
        const row = map.get(et.employee_id)!;
        const amt = +et.amount;
        row.tips.push({ date, tipId: tip.id, amount: amt });
        row.total += amt;
      }
    }
    return Array.from(map.values());
  });

  grandTotalEmployees = computed(() => this.employeeRows().reduce((s, r) => s + r.total, 0));

  dayRows = computed(() => {
    const map = new Map<string, number>();
    for (const tip of this.tips()) {
      const date = tip.created_at.slice(0, 10);
      map.set(date, (map.get(date) ?? 0) + +tip.amount);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, total]) => ({ date, total }));
  });

  grandTotalDays = computed(() => this.dayRows().reduce((s, r) => s + r.total, 0));

  ngOnInit(): void {
    this.load();
    this.svc.getInvoices().subscribe({ next: list => this.invoices.set(list) });
    this.svc.getEmployees().subscribe({ next: list => this.employees.set(list) });
  }

  load(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.tips.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  // --- Distribution panel ---
  openDistPanel(): void {
    const rows = this.employeeRows();
    if (!rows.length) return;
    this.distLines.set(rows.map(r => ({ employee_id: r.employee_id, name: r.name, value: 0, computed: 0 })));
    this.distError.set(null);
    this.distApplied.set(false);
    this.showDistPanel.set(true);
  }

  resetDist(): void {
    this.distApplied.set(false);
    this.distLines.set([]);
    this.showDistPanel.set(false);
  }

  onDistValueChange(): void {
    const lines = this.distLines();
    const total = this.grandTotalEmployees();
    const mode  = this.distMode();
    if (mode === 'percentage') {
      const sum = lines.reduce((s, l) => s + l.value, 0);
      this.distError.set(sum > 100 ? 'La suma de porcentajes no puede superar 100%' : null);
      this.distLines.set(lines.map(l => ({ ...l, computed: +(total * l.value / 100).toFixed(0) })));
    } else {
      const sum = lines.reduce((s, l) => s + l.value, 0);
      this.distError.set(sum > total ? `La suma no puede superar ${this.formatCurrency(total)}` : null);
      this.distLines.set(lines.map(l => ({ ...l, computed: l.value })));
    }
  }

  updateDistLine(i: number, value: number): void {
    const total   = this.grandTotalEmployees();
    const mode    = this.distMode();
    const updated = this.distLines().map((l, idx) => {
      if (idx !== i) return l;
      const computed = mode === 'percentage' ? +(total * value / 100).toFixed(0) : value;
      return { ...l, value, computed };
    });
    this.distLines.set(updated);
    this.distApplied.set(true);
    const sum = updated.reduce((s, l) => s + l.value, 0);
    this.distError.set(
      mode === 'percentage'
        ? (sum > 100 ? 'La suma de porcentajes no puede superar 100%' : null)
        : (sum > total ? `La suma no puede superar ${this.formatCurrency(total)}` : null)
    );
    this.saveDistribution();
  }

  distributeEvenly(): void {
    const lines = this.distLines();
    const total = this.grandTotalEmployees();
    const mode  = this.distMode();
    const even  = mode === 'percentage' ? +(100 / lines.length).toFixed(2) : +(total / lines.length).toFixed(0);
    this.distLines.set(lines.map(l => ({ ...l, value: even, computed: mode === 'percentage' ? +(total * even / 100).toFixed(0) : even })));
    this.distApplied.set(true);
    this.distError.set(null);
    this.saveDistribution();
  }

  saveDistribution(): void {
    if (this.distError()) return;
    const distMap = new Map<number, number>();
    this.distLines().forEach(l => distMap.set(l.employee_id, l.computed));

    const calls = this.tips()
      .filter(t => t.employee_tips.length > 0)
      .map(t => {
        const tipTotal = t.employee_tips.reduce((s, et) => s + +et.amount, 0);
        const amounts  = t.employee_tips.map(et => {
          const empTotal = distMap.get(et.employee_id) ?? +et.amount;
          const ratio    = tipTotal > 0 ? +et.amount / tipTotal : 1 / t.employee_tips.length;
          return +(empTotal * ratio).toFixed(0);
        });
        return this.svc.updateAmounts(t.id, amounts);
      });

    if (!calls.length) return;
    this.savingDist.set(true);
    let completed = 0;
    calls.forEach(call => call.subscribe({
      next: () => { if (++completed === calls.length) { this.savingDist.set(false); this.showToast('Distribución guardada', 'success'); } },
      error: () => { this.savingDist.set(false); this.showToast('Error al guardar distribución', 'error'); },
    }));
  }

  // --- Modal ---
  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.empLines.set([]);
    this.calculatedAmount.set(0);
    this.form.reset({ status: 'pending', tip_type: 'percentage', tip_value: null });
    this.showModal.set(true);
  }

  openEdit(tip: Tip): void {
    this.editingId.set(tip.id);
    this.serverErrors.set({});
    this.empLines.set(tip.employee_tips.map(et => ({ employee_id: et.employee_id, amount: +et.amount })));
    this.calculatedAmount.set(+tip.amount);
    this.form.patchValue({ invoice_id: tip.invoice_id, tip_type: 'fixed', tip_value: +tip.amount, status: tip.status });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  addEmpLine(): void {
    const total    = this.calculatedAmount();
    const newCount = this.empLines().length + 1;
    const even     = +(total / newCount).toFixed(0);
    this.empLines.update(l => [...l.map(line => ({ ...line, amount: even })), { employee_id: 0, amount: even }]);
  }

  removeEmpLine(i: number): void {
    const remaining = this.empLines().length - 1;
    if (remaining === 0) { this.empLines.set([]); return; }
    const even = +(this.calculatedAmount() / remaining).toFixed(0);
    this.empLines.update(l => l.filter((_, idx) => idx !== i).map(line => ({ ...line, amount: even })));
  }

  updateEmpLine(i: number, field: 'employee_id' | 'amount', val: string): void {
    this.empLines.update(l => l.map((line, idx) => idx === i ? { ...line, [field]: +val } : line));
  }

  empLinesTotal = computed(() => this.empLines().reduce((s, l) => s + l.amount, 0));
  get amountValue(): number { return this.calculatedAmount(); }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (this.calculatedAmount() <= 0) return;
    const raw  = this.form.getRawValue() as any;
    const body: TipBody = {
      branch_id:  this.svc.branchId,
      invoice_id: raw.invoice_id,
      amount:     this.calculatedAmount(),
      status:     raw.status,
    };
    const lines = this.empLines().filter(l => l.employee_id > 0 && l.amount > 0);
    if (lines.length) body.employees = lines;

    this.saving.set(true);
    this.serverErrors.set({});
    const id   = this.editingId();
    const req$ = id ? this.svc.update(id, body) : this.svc.create(body);
    req$.subscribe({
      next: () => { this.load(); this.showModal.set(false); this.saving.set(false); this.showToast(id ? 'Propina actualizada' : 'Propina creada', 'success'); },
      error: (err: any) => {
        if (err?.status === 422) this.serverErrors.set(err.error.errors ?? {});
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  toggleStatus(tip: Tip): void {
    this.svc.toggleStatus(tip.id).subscribe({
      next: updated => this.tips.update(list => list.map(t => t.id === tip.id ? updated : t)),
      error: () => this.showToast('Error al cambiar estado', 'error'),
    });
  }

  confirmDelete(tip: Tip): void { this.toDelete.set(tip); }
  cancelDelete(): void          { this.toDelete.set(null); }

  doDelete(): void {
    const tip = this.toDelete();
    if (!tip) return;
    this.svc.delete(tip.id).subscribe({
      next: () => { this.tips.update(l => l.filter(t => t.id !== tip.id)); this.toDelete.set(null); this.showToast('Propina eliminada', 'success'); },
      error: (err: any) => { this.toDelete.set(null); this.showToast(err?.error?.message ?? 'Error al eliminar', 'error'); },
    });
  }

  formatCurrency(val: number): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(val);
  }

  formatDate(val: string): string {
    return new Date(val + 'T00:00:00').toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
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
