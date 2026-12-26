import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';
import { EmployeePerformance } from './employees.service';

@Injectable({ providedIn: 'root' })
export class PerformanceService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<EmployeePerformance[]> {
    return this.api.get<EmployeePerformance[]>('employees/performance', { branch_id: this.branchId });
  }

  getById(id: number): Observable<EmployeePerformance> {
    return this.api.get<EmployeePerformance>(`employees/${id}/performance`);
  }
}
