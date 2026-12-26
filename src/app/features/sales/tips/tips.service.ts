import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface EmployeeTip {
  id: number;
  employee_id: number;
  amount: string;
  status: 'pending' | 'paid';
  paid_at: string | null;
  employee: { id: number; first_name: string; last_name: string };
}

export interface Tip {
  id: number;
  branch_id: number;
  invoice_id: number;
  amount: string;
  status: 'pending' | 'paid';
  paid_at: string | null;
  created_at: string;
  invoice: { id: number; invoice_number: number; total: string; order_id: number };
  employee_tips: EmployeeTip[];
}

export interface TipBody {
  branch_id: number;
  invoice_id: number;
  amount: number;
  status?: string;
  employees?: { employee_id: number; amount: number }[];
}

@Injectable({ providedIn: 'root' })
export class TipsService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<Tip[]> {
    return this.api.get<Tip[]>('tips', { branch_id: this.branchId });
  }

  getInvoices(): Observable<{ id: number; invoice_number: number; total: string }[]> {
    return this.api.get<any[]>('invoices', { branch_id: this.branchId });
  }

  getEmployees(): Observable<{ id: number; first_name: string; last_name: string }[]> {
    return this.api.get<any[]>('employees', { branch_id: this.branchId });
  }

  create(body: TipBody): Observable<Tip> {
    return this.api.post<Tip>('tips', body);
  }

  update(id: number, body: TipBody): Observable<Tip> {
    return this.api.put<Tip>(`tips/${id}`, body);
  }

  updateAmounts(id: number, amounts: number[]): Observable<{ message: string }> {
    return this.api.put<{ message: string }>(`tips/${id}`, { amounts });
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`tips/${id}`);
  }

  toggleStatus(id: number): Observable<Tip> {
    return this.api.patch<Tip>(`tips/${id}/status`, {});
  }
}
