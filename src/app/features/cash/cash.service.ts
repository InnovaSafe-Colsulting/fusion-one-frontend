import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { BranchStateService } from '../../core/services/branch-state.service';
import { TenantService } from '../../core/services/tenant.service';

export interface CashRegister {
  id: number;
  tenant_id: number;
  branch_id: number;
  name: string;
  code: string;
  opened_by: number;
  opening_amount: number | string;
  actual_amount: number | string;
  status: 'active' | 'inactive' | 'closed';
  opened_at: string | null;
  closed_at: string | null;
  branch?: { id: number; name: string };
  employee?: { id: number; first_name: string; last_name: string };
}

export interface CashMovement {
  id: number;
  cash_register_id: number;
  user_id: number;
  type: 'income' | 'withdrawal';
  amount: number;
  reason: string;
  entity?: string | null;
  entity_id?: number | null;
  created_at: string;
  user?: { id: number; first_name: string; last_name: string };
}

export interface OpenCashBody {
  tenant_id: number;
  branch_id: number;
  name: string;
  code: string;
  opened_by: number;
  opening_amount: number;
  actual_amount: number;
  status: 'active';
  opened_at: string;
}

export interface CloseCashBody {
  actual_amount: number;
  report_email: string;
}

export interface CashMovementBody {
  cash_register_id: number;
  user_id: number;
  type: 'income' | 'withdrawal';
  amount: number;
  reason: string;
  entity?: string | null;
  entity_id?: number | null;
}

@Injectable({ providedIn: 'root' })
export class CashService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);
  private tenantSvc   = inject(TenantService);

  get branchId(): number  { return this.branchState.selectedBranchId() ?? 1; }
  get tenantId(): number  { return +(this.tenantSvc.getTenantId() ?? 1); }

  getCurrent(): Observable<CashRegister | null> {
    return this.api.get<CashRegister | null>('cash-registers/current', { branch_id: this.branchId });
  }

  getHistory(): Observable<CashRegister[]> {
    return this.api.get<CashRegister[]>('cash-registers', { branch_id: this.branchId });
  }

  open(body: OpenCashBody): Observable<CashRegister> {
    return this.api.post<CashRegister>('cash-registers', body);
  }

  close(id: number, body: CloseCashBody): Observable<CashRegister> {
    return this.api.post<CashRegister>(`cash-registers/${id}/close`, body);
  }

  getMovements(cashSessionId: number): Observable<CashMovement[]> {
    return this.api.get<CashMovement[]>('cash-movements', { cash_session_id: cashSessionId });
  }

  createMovement(body: CashMovementBody): Observable<CashMovement> {
    return this.api.post<CashMovement>('cash-movements', body);
  }
}
