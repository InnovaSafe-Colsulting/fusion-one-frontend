import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface CommissionRule {
  id: number;
  branch_id: number;
  position_id: number | null;
  name: string;
  type: string;
  value: string;
  status: 'active' | 'inactive';
  position?: { id: number; name: string } | null;
}

export interface EmployeeCommission {
  id: number;
  branch_id: number;
  employee_id: number;
  commission_rule_id: number;
  invoice_id: number | null;
  amount: string;
  status: 'pending' | 'paid';
  paid_at: string | null;
  employee?: { id: number; first_name: string; last_name: string };
  commission_rule?: { id: number; name: string; type: string };
  invoice?: { id: number; invoice_number: number; total: string } | null;
}

@Injectable({ providedIn: 'root' })
export class CommissionsService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<CommissionRule[]> {
    return this.api.get<CommissionRule[]>('commission-rules', { branch_id: this.branchId });
  }

  getTypes(): Observable<string[]> {
    return this.api.get<string[]>('commission-rules/types');
  }

  create(body: { position_id?: number | null; name: string; type: string; value: number; status?: string }): Observable<CommissionRule> {
    return this.api.post<CommissionRule>('commission-rules', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: { position_id?: number | null; name?: string; type?: string; value?: number; status?: string }): Observable<CommissionRule> {
    return this.api.put<CommissionRule>(`commission-rules/${id}`, { ...body, branch_id: this.branchId });
  }

  toggleStatus(id: number): Observable<CommissionRule> {
    return this.api.patch<CommissionRule>(`commission-rules/${id}/status`, {});
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`commission-rules/${id}`);
  }

  getEmployeeCommissions(): Observable<EmployeeCommission[]> {
    return this.api.get<EmployeeCommission[]>('employee-commissions', { branch_id: this.branchId });
  }

  toggleEmployeeCommissionStatus(id: number): Observable<EmployeeCommission> {
    return this.api.patch<EmployeeCommission>(`employee-commissions/${id}/status`, {});
  }
}
