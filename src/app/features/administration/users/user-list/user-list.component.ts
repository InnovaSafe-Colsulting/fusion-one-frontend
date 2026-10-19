import { Component, inject, signal, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { UserService } from '../../../../core/services/user.service';
import { User } from '../../../../core/models/user.model';
import { DatePipe } from '@angular/common';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './user-list.component.html',
  styleUrl: './user-list.component.scss',
})
export class UserListComponent implements OnInit {
  private userService = inject(UserService);
  private router      = inject(Router);

  users        = signal<User[]>([]);
  loading      = signal(true);
  userToDelete = signal<User | null>(null);

  ngOnInit(): void { this.loadUsers(); }

  loadUsers(): void {
    this.loading.set(true);
    this.userService.getUsers().subscribe(data => {
      this.users.set(data);
      this.loading.set(false);
    });
  }

  toggleStatus(user: User): void {
    this.userService.toggleStatus(user.id, !user.is_active).subscribe(updated => {
      this.users.update(list =>
        list.map(u => u.id === updated.id ? { ...u, is_active: updated.is_active } : u)
      );
    });
  }

  goCreate(): void           { this.router.navigate(['/administration/users/new']); }
  goEdit(id: number): void   { this.router.navigate(['/administration/users/edit', id]); }
  confirmDelete(u: User): void { this.userToDelete.set(u); }
  cancelDelete(): void         { this.userToDelete.set(null); }

  doDelete(): void {
    const u = this.userToDelete();
    if (!u) return;
    this.userService.deleteUser(u.id).subscribe(() => {
      this.users.update(list => list.filter(x => x.id !== u.id));
      this.userToDelete.set(null);
    });
  }
}
