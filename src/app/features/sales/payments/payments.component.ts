import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaymentsService, PaymentLine, PendingInvoice } from './payments.service';
import { PaymentMethodService } from '../../../core/services/payment-method.service';
import { PaymentMethod } from '../../../core/models/payment-method.model';

interface PayRow {
  payment_method_id: number | null;
  amount: number;
  reference: string;
}

@Component({
  selector: 'app-payments',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './payments.component.html',
  styleUrl: './payments.component.scss',
})
export class PaymentsComponent implements OnInit {
  private svc        = inject(PaymentsService);
  private methodsSvc = inject(PaymentMethodService);

  invoices        = signal<PendingInvoice[]>([]);
  paymentMethods  = signal<PaymentMethod[]>([]);
  loading         = signal(true);
  paying          = signal(false);
  activeInvoice   = signal<PendingInvoice | null>(null);
  expandedId      = signal<number | null>(null);
  payRows         = signal<PayRow[]>([{ payment_method_id: null, amount: 0, reference: '' }]);
  toast           = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  totalPaid = computed(() => this.payRows().reduce((s, r) => s + (r.amount || 0), 0));
  change    = computed(() => Math.max(0, this.totalPaid() - +(this.activeInvoice()?.total ?? 0)));
  remaining = computed(() => Math.max(0, +(this.activeInvoice()?.total ?? 0) - this.totalPaid()));
  canPay = computed(() =>
    this.totalPaid() >= +(this.activeInvoice()?.total ?? 0) &&
    this.payRows().every(r => r.payment_method_id) &&
    this.payRows().every(r => this.isCash(r.payment_method_id) || !!r.reference.trim())
  );

  ngOnInit(): void {
    this.loadAll();
    this.methodsSvc.getAll().subscribe(methods => {
      this.paymentMethods.set(methods.filter(m => m.is_active));
    });
  }

  loadAll(): void {
    this.loading.set(true);
    this.svc.getInvoices().subscribe({
      next: list => { this.invoices.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  toggleExpand(id: number): void {
    this.expandedId.update(cur => cur === id ? null : id);
  }

  openPay(invoice: PendingInvoice): void {
    this.activeInvoice.set(invoice);
    this.payRows.set([{ payment_method_id: null, amount: +invoice.total, reference: '' }]);
  }

  closeModal(): void { this.activeInvoice.set(null); }

  addRow(): void {
    this.payRows.update(rows => [...rows, { payment_method_id: null, amount: 0, reference: '' }]);
  }

  removeRow(idx: number): void {
    if (this.payRows().length === 1) return;
    this.payRows.update(rows => rows.filter((_, i) => i !== idx));
  }

  updateRow(idx: number, field: keyof PayRow, value: any): void {
    this.payRows.update(rows => rows.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  }

  methodName(id: number | null): string {
    if (!id) return '—';
    return this.paymentMethods().find(m => m.id === id)?.name ?? `#${id}`;
  }

  isCash(methodId: number | null): boolean {
    if (!methodId) return false;
    return this.paymentMethods().find(m => m.id === methodId)?.code === 'CASH';
  }

  isFixed(methodId: number | null): boolean {
    if (!methodId) return false;
    const code = this.paymentMethods().find(m => m.id === methodId)?.code;
    return ['TRANSFER', 'DIGITAL_WALLET', 'GIFT_CARD', 'CREDIT'].includes(code ?? '');
  }

  onMethodChange(idx: number, methodId: number): void {
    const invoice = this.activeInvoice();
    if (!invoice) return;
    const amount = this.isFixed(methodId) ? +invoice.total : this.payRows()[idx].amount;
    this.payRows.update(rows => rows.map((r, i) => i === idx ? { ...r, payment_method_id: methodId, amount } : r));
  }

  confirmPay(): void {
    const invoice = this.activeInvoice();
    if (!invoice || !this.canPay()) return;
    this.paying.set(true);
    const lines: PaymentLine[] = this.payRows().map(r => ({
      payment_method_id: r.payment_method_id!,
      amount: r.amount,
      reference: r.reference || undefined,
    }));
    this.svc.createPayment({ invoice_id: invoice.id, order_id: invoice.order?.id ?? null, branch_id: invoice.branch_id ?? this.svc.branchId, status: 'completed', lines }).subscribe({
      next: () => {
        this.invoices.update(list => list.filter(i => i.id !== invoice.id));
        this.activeInvoice.set(null);
        this.expandedId.set(null);
        this.paying.set(false);
        this.showToast(`Comprobante POS-${invoice.invoice_number} cobrado`, 'success');
      },
      error: (err: any) => {
        this.paying.set(false);
        this.showToast(err?.error?.message ?? 'Error al registrar pago', 'error');
      },
    });
  }

  formatCurrency(val: string | number | null): string {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val);
  }

  formatDate(val: string | null): string {
    if (!val) return '—';
    return new Date(val).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
