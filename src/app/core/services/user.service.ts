import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiService } from './api.service';
import { User } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class UserService {
  private api = inject(ApiService);

  getUsers(): Observable<User[]>                                  { return this.api.get<User[]>('users'); }
  getUser(id: number): Observable<User>                          { return this.api.get<User>(`users/${id}`); }
  createUser(body: Partial<User> & { password: string; role_id: number }): Observable<User> { return this.api.post<User>('users', body); }
  updateUser(id: number, body: Partial<User> & { role_id?: number; password?: string }): Observable<User> { return this.api.put<User>(`users/${id}`, body); }
  toggleStatus(id: number, is_active: boolean): Observable<User> { return this.api.patch<{ message: string; data: User }>(`users/${id}/status`, { is_active }).pipe(map(res => res.data)); }
  deleteUser(id: number): Observable<void>                       { return this.api.delete<void>(`users/${id}`); }
}
