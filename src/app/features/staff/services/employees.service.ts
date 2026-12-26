import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/services/api.service';
import { BranchStateService } from '../../../core/services/branch-state.service';

export interface EmployeePosition {
  id: number;
  name: string;
}

export interface Employee {
  id: number;
  branch_id: number;
  user_id: number | null;
  document_type: string;
  document_number: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  hire_date: string | null;
  status: 'active' | 'inactive';
  user?: { id: number; first_name: string; last_name: string; email: string };
  positions?: EmployeePosition[];
}

export interface CreateEmployeeBody {
  branch_id?: number;
  position_id?: number | null;
  document_type: string;
  document_number: string;
  first_name: string;
  last_name: string;
  phone?: string;
  email?: string;
  hire_date?: string;
  status?: string;
}

export interface EmployeePerformance {
  employee: { id: number; first_name: string; last_name: string };
  orders_attended: number;
  total_sales: number;
  commissions_pending: number;
  commissions_paid: number;
}

@Injectable({ providedIn: 'root' })
export class EmployeesService {
  private api         = inject(ApiService);
  private branchState = inject(BranchStateService);

  get branchId(): number { return this.branchState.selectedBranchId() ?? 1; }

  getAll(): Observable<Employee[]> {
    return this.api.get<Employee[]>('employees', { branch_id: this.branchId });
  }

  create(body: CreateEmployeeBody): Observable<Employee> {
    return this.api.post<Employee>('employees', { ...body, branch_id: this.branchId });
  }

  update(id: number, body: Omit<CreateEmployeeBody, 'role_id' | 'document_number' | 'document_type'>): Observable<Employee> {
    return this.api.put<Employee>(`employees/${id}`, { ...body, branch_id: this.branchId });
  }

  toggleStatus(id: number): Observable<Employee> {
    return this.api.patch<Employee>(`employees/${id}/status`, {});
  }

  delete(id: number): Observable<void> {
    return this.api.delete<void>(`employees/${id}`);
  }

  getPerformance(id: number): Observable<EmployeePerformance> {
    return this.api.get<EmployeePerformance>(`employees/${id}/performance`);
  }
}
