import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './api.service';
import { Role } from '../models/role.model';

@Injectable({ providedIn: 'root' })
export class RoleService {
  private api = inject(ApiService);

  getRoles(): Observable<Role[]>                                  { return this.api.get<Role[]>('roles'); }
  getRole(id: number): Observable<Role>                          { return this.api.get<Role>(`roles/${id}`); }
  createRole(body: Partial<Role>): Observable<Role>              { return this.api.post<Role>('roles', body); }
  updateRole(id: number, body: Partial<Role>): Observable<Role>  { return this.api.put<Role>(`roles/${id}`, body); }
  toggleStatus(id: number, is_active: boolean): Observable<Role> { return this.api.patch<{ message: string; data: Role }>(`roles/${id}/status`, { is_active }).pipe(map(res => res.data)); }
  deleteRole(id: number): Observable<void>                       { return this.api.delete<void>(`roles/${id}`); }
}
