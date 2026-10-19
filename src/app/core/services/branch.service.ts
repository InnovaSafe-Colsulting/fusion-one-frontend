import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './api.service';
import { Branch } from '../models/branch.model';

@Injectable({ providedIn: 'root' })
export class BranchService {
  private api = inject(ApiService);

  getBranches(): Observable<Branch[]>        { return this.api.get<Branch[]>('branches'); }
  getActiveBranches(): Observable<Branch[]>  { return this.api.get<any>('branches/active').pipe(map(r => Array.isArray(r) ? r : (r?.data ?? []))); }
  getBranch(id: number): Observable<Branch>                        { return this.api.get<Branch>(`branches/${id}`); }
  createBranch(body: Partial<Branch>): Observable<Branch>          { return this.api.post<Branch>('branches', body); }
  updateBranch(id: number, body: Partial<Branch>): Observable<Branch> { return this.api.put<Branch>(`branches/${id}`, body); }
  toggleStatus(id: number, is_active: boolean): Observable<Branch> { return this.api.patch<{ message: string; data: Branch }>(`branches/${id}/status`, { is_active }).pipe(map(res => res.data)); }
  deleteBranch(id: number): Observable<void>                       { return this.api.delete<void>(`branches/${id}`); }
}
