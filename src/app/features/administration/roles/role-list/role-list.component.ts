import { Component, inject, signal, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { RoleService } from '../../../../core/services/role.service';
import { Role } from '../../../../core/models/role.model';

@Component({
  selector: 'app-role-list',
  standalone: true,
  imports: [],
  templateUrl: './role-list.component.html',
  styleUrl: './role-list.component.scss',
})
export class RoleListComponent implements OnInit {
  private roleService = inject(RoleService);
  private router      = inject(Router);

  roles        = signal<Role[]>([]);
  loading      = signal(true);
  roleToDelete = signal<Role | null>(null);

  ngOnInit(): void { this.loadRoles(); }

  loadRoles(): void {
    this.loading.set(true);
    this.roleService.getRoles().subscribe(data => {
      this.roles.set(data);
      this.loading.set(false);
    });
  }

  toggleStatus(role: Role): void {
    this.roleService.toggleStatus(role.id, !role.is_active).subscribe(updated => {
      this.roles.update(list =>
        list.map(r => r.id === updated.id ? { ...r, is_active: updated.is_active } : r)
      );
    });
  }

  goCreate(): void             { this.router.navigate(['/administration/roles/new']); }
  goEdit(id: number): void     { this.router.navigate(['/administration/roles/edit', id]); }
  confirmDelete(r: Role): void { this.roleToDelete.set(r); }
  cancelDelete(): void         { this.roleToDelete.set(null); }

  doDelete(): void {
    const r = this.roleToDelete();
    if (!r) return;
    this.roleService.deleteRole(r.id).subscribe(() => {
      this.roles.update(list => list.filter(x => x.id !== r.id));
      this.roleToDelete.set(null);
    });
  }
}
