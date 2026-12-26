import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface Invoice {
  id: number;
  branch_id: number;
  order_id: number;
  customer_id: number | null;
  invoice_number: number;
  prefix: string;
  subtotal: string;
  discount: string;
  tax: string;
  tip: string;
  total: string;
  status: string;
  issued_at: string;
}

export interface CreateInvoiceBody {
  order_id: number;
  customer_id: number | null;
  prefix: string;
  subtotal: number;
  discount: number;
  tax: number;
  tip: number;
  total: number;
}

@Injectable({ providedIn: 'root' })
export class InvoicesService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  private get branchId(): number {
    return this.branchState.selectedBranchId() ?? 1;
  }

  create(body: CreateInvoiceBody): Observable<Invoice> {
    return this.api.post<Invoice>('invoices', { ...body, branch_id: this.branchId });
  }
}
