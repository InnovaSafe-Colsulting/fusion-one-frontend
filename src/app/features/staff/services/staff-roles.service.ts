import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface StaffRole {
  id: number;
  name: string;
  description: string | null;
  status: 'active' | 'inactive';
}

@Injectable({ providedIn: 'root' })
export class StaffRolesService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<StaffRole[]> {
    return this.api.get<StaffRole[]>('positions', { branch_id: this.branchId });
  }

  create(body: { name: string; description?: string; status?: string }): Observable<StaffRole> {
    return this.api.post<StaffRole>('positions', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: { name?: string; description?: string; status?: string }): Observable<StaffRole> {
    return this.api.put<StaffRole>(`positions/${id}`, { ...body, branch_id: this.branchId });
  }

  toggleStatus(id: number): Observable<StaffRole> {
    return this.api.patch<StaffRole>(`positions/${id}/status`, {});
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`positions/${id}`);
  }
}
