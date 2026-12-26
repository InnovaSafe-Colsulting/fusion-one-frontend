import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface InvoiceItem {
  id: number;
  quantity: number;
  unit_price: string;
  subtotal: string;
  product: { id: number; name: string; price: string };
}

export interface InvoiceOrder {
  id: number;
  order_number: number;
  type: string;
  table_id: number | null;
  items: InvoiceItem[];
}

export interface PendingInvoice {
  id: number;
  invoice_number: number;
  prefix?: string;
  subtotal: string;
  discount: string;
  tax: string;
  tip?: string | null;
  total: string;
  status: string;
  issued_at: string;
  branch_id?: number;
  order: InvoiceOrder | null;
  customer: { id: number; name: string } | null;
}

export interface PaymentLine {
  payment_method_id: number;
  amount: number;
  reference?: string;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number {
    return this.branchState.selectedBranchId() ?? 1;
  }

  getInvoices(): Observable<PendingInvoice[]> {
    return this.api.get<PendingInvoice[]>('invoices', { branch_id: this.branchId, status: 'pending' });
  }

  createPayment(body: { invoice_id: number; order_id: number | null; branch_id: number; status: string; lines: PaymentLine[] }): Observable<unknown> {
    return this.api.post<any>('payments', body);
  }
}
