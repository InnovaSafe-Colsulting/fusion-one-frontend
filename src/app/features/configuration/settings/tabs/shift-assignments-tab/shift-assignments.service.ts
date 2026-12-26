import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../../../core/services/api.service';
import { BranchStateService } from '../../../../../core/services/branch-state.service';

export interface ShiftAssignment {
  id: number;
  branch_id: number;
  employee_id: number;
  schedule_id: number | null;
  starts_at: string;
  ends_at: string;
  status: 'active' | 'inactive';
  employee?: { id: number; first_name: string; last_name: string; positions?: { id: number; name: string }[] };
  schedule?: { id: number; name: string };
}

export interface ShiftAssignmentBody {
  branch_id: number;
  employee_id: number;
  position_id: number | null;
  shift_id: number;
  status: 'active' | 'inactive';
}

@Injectable({ providedIn: 'root' })
export class ShiftAssignmentsService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<ShiftAssignment[]> {
    return this.api.get<ShiftAssignment[]>('shifts', { branch_id: this.branchId });
  }

  create(body: ShiftAssignmentBody): Observable<ShiftAssignment> {
    return this.api.post<ShiftAssignment>('shifts', body);
  }

  update(id: number, body: ShiftAssignmentBody): Observable<ShiftAssignment> {
    return this.api.put<ShiftAssignment>(`shifts/${id}`, body);
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`shifts/${id}`);
  }
}
