import { Component, inject, signal, OnInit, computed } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { PermissionService } from '../../../core/services/permission.service';
import { ModuleService } from '../../../core/services/module.service';
import { RolePermissionService } from '../../../core/services/role-permission.service';
import { RoleService } from '../../../core/services/role.service';
import { Permission } from '../../../core/models/permission.model';
import { Module } from '../../../core/models/module.model';
import { RolePermission } from '../../../core/models/role-permission.model';
import { Role } from '../../../core/models/role.model';

type Tab = 'permissions' | 'assigned';
type FormMode = 'create' | 'edit' | null;

@Component({
  selector: 'app-permissions',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './permissions.component.html',
  styleUrl: './permissions.component.scss',
})
export class PermissionsComponent implements OnInit {
  private fb                   = inject(FormBuilder);
  private permissionService    = inject(PermissionService);
  private moduleService        = inject(ModuleService);
  private rolePermService      = inject(RolePermissionService);
  private roleService          = inject(RoleService);

  // Tabs
  activeTab = signal<Tab>('permissions');

  // Tab 1 — Permisos
  permissions      = signal<Permission[]>([]);
  loadingPerms     = signal(true);
  permToDelete     = signal<Permission | null>(null);
  formMode         = signal<FormMode>(null);
  savingPerm       = signal(false);
  permServerErrors = signal<Record<string, string[]>>({});
  editingPermId    = signal<number | null>(null);

  permForm = this.fb.group({
    name:        ['', Validators.required],
    action:      [{ value: '', disabled: true }],
    description: [''],
    is_active:   [true],
  });

  // Tab 2 — Permisos asignados
  roles               = signal<Role[]>([]);
  modules             = signal<Module[]>([]);
  selectedRoleId      = signal<number | null>(null);
  selectedModId       = signal<number | null>(null);
  assigned            = signal<RolePermission[]>([]);
  loadingAssign       = signal(false);
  savingAssign        = signal(false);
  checkedIds          = signal<Set<number>>(new Set());
  moduleAssigned      = signal<RolePermission[]>([]);
  loadingModAssigned  = signal(false);

  filteredAssigned = computed(() => {
    const roleId = this.selectedRoleId();
    const modId  = this.selectedModId();
    return this.moduleAssigned().filter(rp =>
      (!roleId || rp.role_id === roleId) &&
      (!modId  || rp.module_id === modId)
    );
  });

  assignedPermIds   = computed(() => new Set(this.assigned().map(a => a.permission_id)));
  allChecked        = computed(() => this.permissions().length > 0 && this.permissions().every(p => this.checkedIds().has(p.id)));

  // Modal permisos guardados
  showAssignedModal  = signal(false);
  savedAssignment    = signal<{ role: Role | null; module: Module | null; perms: Permission[] } | null>(null);
  rpToDelete         = signal<RolePermission | null>(null);

  ngOnInit(): void {
    this.loadPermissions();
    this.loadModuleAssigned();

    this.permForm.get('name')!.valueChanges.subscribe(val => {
      const action = this.generateAction(val ?? '');
      this.permForm.get('action')!.setValue(action, { emitEvent: false });
    });

    forkJoin({
      roles:   this.roleService.getRoles(),
      modules: this.moduleService.getRootModules(),
    }).subscribe(({ roles, modules }) => {
      this.roles.set(roles);
      this.modules.set(modules);
    });
  }

  private generateAction(name: string): string {
    return name.trim().toLowerCase()
      .replace(/á/g,'a').replace(/é/g,'e').replace(/í/g,'i').replace(/ó/g,'o').replace(/ú/g,'u')
      .replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
  }

  loadPermissions(): void {
    this.loadingPerms.set(true);
    this.permissionService.getPermissions().subscribe(data => {
      this.permissions.set(data);
      this.loadingPerms.set(false);
    });
  }

  // Toggle estado permiso
  togglePermStatus(p: Permission): void {
    this.permissionService.toggleStatus(p.id, !p.is_active).subscribe(updated => {
      this.permissions.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
    });
  }

  // Formulario crear/editar
  openCreate(): void {
    this.permForm.reset({ name: '', action: '', description: '', is_active: true });
    this.editingPermId.set(null);
    this.permServerErrors.set({});
    this.formMode.set('create');
  }

  openEdit(p: Permission): void {
    this.permForm.patchValue(p);
    this.editingPermId.set(p.id);
    this.permServerErrors.set({});
    this.formMode.set('edit');
  }

  closeForm(): void { this.formMode.set(null); }

  savePerm(): void {
    if (this.permForm.invalid) return;
    this.savingPerm.set(true);
    this.permServerErrors.set({});

    const body: Partial<Permission> = {
      name:        this.permForm.get('name')!.value ?? '',
      action:      this.permForm.get('action')!.value ?? '',
      description: this.permForm.get('description')!.value ?? '',
      is_active:   this.permForm.get('is_active')!.value ?? true,
    };

    const id = this.editingPermId();
    const req$ = id
      ? this.permissionService.updatePermission(id, body)
      : this.permissionService.createPermission(body);

    req$.subscribe({
      next: () => { this.loadPermissions(); this.formMode.set(null); this.savingPerm.set(false); },
      error: (err) => {
        if (err?.status === 422 && err?.error?.errors) this.permServerErrors.set(err.error.errors);
        this.savingPerm.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const errs = this.permServerErrors()[field];
    return errs?.length ? errs[0] : null;
  }

  confirmDeletePerm(p: Permission): void { this.permToDelete.set(p); }
  cancelDeletePerm(): void               { this.permToDelete.set(null); }

  doDeletePerm(): void {
    const p = this.permToDelete();
    if (!p) return;
    this.permissionService.deletePermission(p.id).subscribe(() => {
      this.permissions.update(list => list.filter(x => x.id !== p.id));
      this.permToDelete.set(null);
    });
  }

  // Tab 2 — Permisos asignados
  onRoleChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.selectedRoleId.set(val ? +val : null);
    this.loadAssigned();
  }

  onModuleChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    this.selectedModId.set(val ? +val : null);
    this.loadAssigned();
  }

  loadModuleAssigned(): void {
    this.loadingModAssigned.set(true);
    this.rolePermService.getRolePermissions().subscribe(data => {
      this.moduleAssigned.set(data);
      this.loadingModAssigned.set(false);
    });
  }

  loadAssigned(): void {
    const roleId = this.selectedRoleId();
    const modId  = this.selectedModId();
    if (!roleId || !modId) { this.assigned.set([]); this.checkedIds.set(new Set()); return; }

    this.loadingAssign.set(true);
    this.rolePermService.getRolePermissions(roleId, modId).subscribe(data => {
      this.assigned.set(data);
      this.checkedIds.set(new Set(data.map(a => a.permission_id)));
      this.loadingAssign.set(false);
    });
  }

  isChecked(permId: number): boolean { return this.checkedIds().has(permId); }

  confirmDeleteRp(rp: RolePermission): void { this.rpToDelete.set(rp); }
  cancelDeleteRp(): void                    { this.rpToDelete.set(null); }

  doDeleteRp(): void {
    const rp = this.rpToDelete();
    if (!rp) return;
    this.rolePermService.remove(rp.id).subscribe(() => {
      this.moduleAssigned.update(list => list.filter(x => x.id !== rp.id));
      this.rpToDelete.set(null);
    });
  }

  toggleAll(): void {
    const all = this.permissions().map(p => p.id);
    this.checkedIds.set(this.allChecked() ? new Set() : new Set(all));
  }

  toggleCheck(permId: number): void {
    const set = new Set(this.checkedIds());
    set.has(permId) ? set.delete(permId) : set.add(permId);
    this.checkedIds.set(set);
  }

  saveAssigned(): void {
    const roleId = this.selectedRoleId();
    const modId  = this.selectedModId();
    if (!roleId || !modId) return;

    this.savingAssign.set(true);
    const current  = this.assignedPermIds();
    const selected = this.checkedIds();

    const toAdd    = [...selected].filter(id => !current.has(id));
    const toRemove = this.assigned().filter(a => !selected.has(a.permission_id));

    const adds$    = toAdd.map(pid => this.rolePermService.assign({ role_id: roleId, permission_id: pid, module_id: modId }));
    const removes$ = toRemove.map(a => this.rolePermService.remove(a.id));

    const all$ = [...adds$, ...removes$];
    if (!all$.length) { this.savingAssign.set(false); return; }

    forkJoin(all$).subscribe({
      next: () => {
        // Snapshot para el modal
        const role   = this.roles().find(r => r.id === roleId) ?? null;
        const module = this.modules().find(m => m.id === modId) ?? null;
        const perms  = this.permissions().filter(p => selected.has(p.id));
        this.savedAssignment.set({ role, module, perms });

        // Reset estado
        this.selectedRoleId.set(null);
        this.selectedModId.set(null);
        this.assigned.set([]);
        this.checkedIds.set(new Set());
        this.loadModuleAssigned();
        this.savingAssign.set(false);
      },
      error: () => this.savingAssign.set(false),
    });
  }
}
