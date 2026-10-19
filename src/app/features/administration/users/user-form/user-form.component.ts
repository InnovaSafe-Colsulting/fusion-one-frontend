import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { UserService } from '../../../../core/services/user.service';
import { CityService } from '../../../../core/services/city.service';
import { RoleService } from '../../../../core/services/role.service';
import { City } from '../../../../core/models/city.model';
import { Role } from '../../../../core/models/user.model';

type Mode = 'create' | 'edit';

@Component({
  selector: 'app-user-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './user-form.component.html',
  styleUrl: './user-form.component.scss',
})
export class UserFormComponent implements OnInit {
  private route       = inject(ActivatedRoute);
  private router      = inject(Router);
  private fb          = inject(FormBuilder);
  private userService = inject(UserService);
  private cityService = inject(CityService);
  private roleService = inject(RoleService);

  mode         = signal<Mode>('create');
  loading      = signal(true);
  saving       = signal(false);
  cities       = signal<City[]>([]);
  roles        = signal<Role[]>([]);
  serverErrors = signal<Record<string, string[]>>({});

  private userId: number | null = null;

  form = this.fb.group({
    first_name: ['', Validators.required],
    last_name:  ['', Validators.required],
    email:      ['', [Validators.required, Validators.email]],
    password:   ['', Validators.required],
    cellphone:  ['', Validators.required],
    city_id:    [null as number | null, Validators.required],
    role_id:    [null as number | null, Validators.required],
    is_active:  [true],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.mode.set('edit');
      this.userId = +id;
      this.form.get('password')!.clearValidators();
      this.form.get('password')!.updateValueAndValidity();

      forkJoin({
        cities: this.cityService.getCities(),
        roles:  this.roleService.getRoles(),
        user:   this.userService.getUser(this.userId),
      }).subscribe(({ cities, roles, user }) => {
        this.cities.set(cities);
        this.roles.set(roles);
        this.form.patchValue({
          ...user,
          role_id: user.roles?.[0]?.id ?? null,
        });
        this.loading.set(false);
      });
    } else {
      forkJoin({
        cities: this.cityService.getCities(),
        roles:  this.roleService.getRoles(),
      }).subscribe(({ cities, roles }) => {
        this.cities.set(cities);
        this.roles.set(roles);
        this.loading.set(false);
      });
    }
  }

  fieldError(field: string): string | null {
    const errs = this.serverErrors()[field];
    return errs?.length ? errs[0] : null;
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});

    const val = this.form.value;
    const body: any = {
      first_name: val.first_name,
      last_name:  val.last_name,
      email:      val.email,
      cellphone:  val.cellphone,
      city_id:    val.city_id,
      role_id:    val.role_id,
      is_active:  val.is_active,
    };
    if (val.password) body.password = val.password;

    const request$ = this.mode() === 'edit' && this.userId
      ? this.userService.updateUser(this.userId, body)
      : this.userService.createUser(body);

    request$.subscribe({
      next: () => this.router.navigate(['/administration/users']),
      error: (err) => {
        if (err?.status === 422 && err?.error?.errors) {
          this.serverErrors.set(err.error.errors);
        }
        this.saving.set(false);
      },
    });
  }

  cancel(): void { this.router.navigate(['/administration/users']); }
}
