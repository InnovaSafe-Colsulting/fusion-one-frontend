import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RoleService } from '../../../../core/services/role.service';
import { Role } from '../../../../core/models/role.model';

type Mode = 'create' | 'edit';

@Component({
  selector: 'app-role-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './role-form.component.html',
  styleUrl: './role-form.component.scss',
})
export class RoleFormComponent implements OnInit {
  private route       = inject(ActivatedRoute);
  private router      = inject(Router);
  private fb          = inject(FormBuilder);
  private roleService = inject(RoleService);

  mode         = signal<Mode>('create');
  loading      = signal(true);
  saving       = signal(false);
  serverErrors = signal<Record<string, string[]>>({});

  private roleId: number | null = null;

  form = this.fb.group({
    name:        ['', Validators.required],
    slug:        [{ value: '', disabled: true }],
    description: [''],
    is_active:   [true],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');

    this.form.get('name')!.valueChanges.subscribe(val => {
      const slug = this.generateSlug(val ?? '');
      this.form.get('slug')!.setValue(slug, { emitEvent: false });
    });

    if (id) {
      this.mode.set('edit');
      this.roleId = +id;
      this.roleService.getRole(this.roleId).subscribe(role => {
        this.form.patchValue(role);
        this.loading.set(false);
      });
    } else {
      this.loading.set(false);
    }
  }

  private generateSlug(name: string): string {
    const clean = name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const words = clean.split('-').filter(Boolean);
    return words.length === 1 ? `${words[0]}-slug` : words.join('-');
  }

  fieldError(field: string): string | null {
    const errs = this.serverErrors()[field];
    return errs?.length ? errs[0] : null;
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});

    const body: Partial<Role> = {
      name:        this.form.get('name')!.value ?? '',
      slug:        this.form.get('slug')!.value ?? '',
      description: this.form.get('description')!.value ?? '',
      is_active:   this.form.get('is_active')!.value ?? true,
    };

    const request$ = this.mode() === 'edit' && this.roleId
      ? this.roleService.updateRole(this.roleId, body)
      : this.roleService.createRole(body);

    request$.subscribe({
      next: () => this.router.navigate(['/administration/roles']),
      error: (err) => {
        if (err?.status === 422 && err?.error?.errors) {
          this.serverErrors.set(err.error.errors);
        }
        this.saving.set(false);
      },
    });
  }

  cancel(): void { this.router.navigate(['/administration/roles']); }
}
