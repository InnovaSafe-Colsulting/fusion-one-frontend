import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { BranchStateService } from '../../../../core/services/branch-state.service';
import { CityService } from '../../../../core/services/city.service';
import { City } from '../../../../core/models/city.model';

type Mode = 'create' | 'edit';

@Component({
  selector: 'app-branch-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './branch-form.component.html',
  styleUrl: './branch-form.component.scss',
})
export class BranchFormComponent implements OnInit {
  private route         = inject(ActivatedRoute);
  private router        = inject(Router);
  private fb            = inject(FormBuilder);
  private branchService      = inject(BranchService);
  private branchStateService = inject(BranchStateService);
  private cityService        = inject(CityService);

  mode    = signal<Mode>('create');
  loading = signal(true);
  saving  = signal(false);
  cities  = signal<City[]>([]);
  serverErrors = signal<Record<string, string[]>>({});

  private branchId: number | null = null;

  form = this.fb.group({
    name:      ['', Validators.required],
    code:      ['', Validators.required],
    address:   ['', Validators.required],
    phone:     ['', Validators.required],
    email:     ['', [Validators.required, Validators.email]],
    city_id:   [null as number | null, Validators.required],
    is_active: [true],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.mode.set('edit');
      this.branchId = +id;
      forkJoin({
        cities: this.cityService.getCities(),
        branch: this.branchService.getBranch(this.branchId),
      }).subscribe(({ cities, branch }) => {
        this.cities.set(cities);
        this.form.patchValue(branch);
        this.loading.set(false);
      });
    } else {
      this.cityService.getCities().subscribe(cities => {
        this.cities.set(cities);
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

    const body = this.form.value;

    const request$ = this.mode() === 'edit' && this.branchId
      ? this.branchService.updateBranch(this.branchId, body as any)
      : this.branchService.createBranch(body as any);

    request$.subscribe({
      next: (branch) => {
        if (this.mode() === 'create') {
          this.branchStateService.branches.update(list => [...list, branch]);
        }
        this.router.navigate(['/administration/branches']);
      },
      error: (err) => {
        if (err?.status === 422 && err?.error?.errors) {
          this.serverErrors.set(err.error.errors);
        }
        this.saving.set(false);
      },
    });
  }

  cancel(): void { this.router.navigate(['/administration/branches']); }
}
