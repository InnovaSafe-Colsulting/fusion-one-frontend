import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface Discount {
  id: number;
  tenant_id: number;
  branch_id: number | null;
  name: string;
  description: string | null;
  percentage: string;
  slug: string;
  max_amount: string | null;
  min_order_total: string | null;
  valid_from: string | null;
  valid_until: string | null;
  status: boolean;
  created_at: string;
  updated_at: string;
}

@Injectable({ providedIn: 'root' })
export class DiscountsService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  private get branchId(): number {
    return this.branchState.selectedBranchId() ?? 1;
  }

  getAll(): Observable<Discount[]> {
    return this.api.get<Discount[]>('discounts', { branch_id: this.branchId });
  }

  create(body: Partial<Discount>): Observable<Discount> {
    return this.api.post<Discount>('discounts', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: Partial<Discount>): Observable<Discount> {
    return this.api.put<Discount>(`discounts/${id}`, { ...body, branch_id: this.branchId });
  }

  toggleStatus(id: number, status: boolean): Observable<Discount> {
    return this.api.patch<Discount>(`discounts/${id}/status`, { status });
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`discounts/${id}`);
  }
}
