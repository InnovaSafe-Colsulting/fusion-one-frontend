import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './api.service';
import { Permission } from '../models/permission.model';

@Injectable({ providedIn: 'root' })
export class PermissionService {
  private api = inject(ApiService);

  getPermissions(): Observable<Permission[]>                                      { return this.api.get<Permission[]>('permissions'); }
  getPermission(id: number): Observable<Permission>                              { return this.api.get<Permission>(`permissions/${id}`); }
  createPermission(body: Partial<Permission>): Observable<Permission>            { return this.api.post<Permission>('permissions', body); }
  updatePermission(id: number, body: Partial<Permission>): Observable<Permission> { return this.api.put<Permission>(`permissions/${id}`, body); }
  toggleStatus(id: number, is_active: boolean): Observable<Permission>          { return this.api.patch<{ message: string; data: Permission }>(`permissions/${id}/status`, { is_active }).pipe(map(res => res.data)); }
  deletePermission(id: number): Observable<void>                                { return this.api.delete<void>(`permissions/${id}`); }
}
