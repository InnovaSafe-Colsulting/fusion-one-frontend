import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export type ShiftStatus = 'scheduled' | 'active' | 'completed' | 'cancelled';

export interface Shift {
  id: number;
  branch_id: number;
  employee_id: number;
  schedule_id: number | null;
  starts_at: string;
  ends_at: string;
  status: ShiftStatus;
  employee?: { id: number; first_name: string; last_name: string };
  schedule?: { id: number; name: string };
}

export interface CreateShiftBody {
  employee_id: number;
  schedule_id?: number | null;
  starts_at: string;
  ends_at: string;
  status?: ShiftStatus;
}

@Injectable({ providedIn: 'root' })
export class ShiftsService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<Shift[]> {
    return this.api.get<Shift[]>('shifts', { branch_id: this.branchId });
  }

  create(body: CreateShiftBody): Observable<Shift> {
    return this.api.post<Shift>('shifts', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: CreateShiftBody): Observable<Shift> {
    return this.api.put<Shift>(`shifts/${id}`, { ...body, branch_id: this.branchId });
  }

  patchStatus(id: number, status: ShiftStatus): Observable<Shift> {
    return this.api.patch<Shift>(`shifts/${id}/status`, { status });
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`shifts/${id}`);
  }
}
