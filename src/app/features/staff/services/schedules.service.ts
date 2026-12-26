import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface Schedule {
  id: number;
  branch_id: number;
  name: string;
  start_time: string;
  end_time: string;
  days: string[];
  status: 'active' | 'inactive';
}

export interface CreateScheduleBody {
  name: string;
  start_time: string;
  end_time: string;
  days: string[];
  status?: string;
}

@Injectable({ providedIn: 'root' })
export class SchedulesService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<Schedule[]> {
    return this.api.get<Schedule[]>('schedules', { branch_id: this.branchId });
  }

  create(body: CreateScheduleBody): Observable<Schedule> {
    return this.api.post<Schedule>('schedules', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: CreateScheduleBody): Observable<Schedule> {
    return this.api.put<Schedule>(`schedules/${id}`, { ...body, branch_id: this.branchId });
  }

  toggleStatus(id: number): Observable<Schedule> {
    return this.api.patch<Schedule>(`schedules/${id}/status`, {});
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`schedules/${id}`);
  }
}
