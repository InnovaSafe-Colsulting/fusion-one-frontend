import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CategoryService } from '../../../core/services/category.service';
import { Category, CategoryActive } from '../../../core/models/category.model';
import { toSlug } from '../../../core/helpers/slug.helper';

@Component({
  selector: 'app-categories',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.scss',
})
export class CategoriesComponent implements OnInit {
  private fb      = inject(FormBuilder);
  private service = inject(CategoryService);

  categories   = signal<Category[]>([]);
  activeList   = signal<CategoryActive[]>([]);
  loading      = signal(true);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  togglingId   = signal<number | null>(null);
  toDelete     = signal<Category | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  form = this.fb.group({
    name:        ['', Validators.required],
    slug:        ['', Validators.required],
    description: [''],
    parent_id:   [null as number | null],
    is_active:   [true],
  });

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    this.service.getAll().subscribe({
      next: list => { this.categories.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
    this.service.getActive().subscribe(list => this.activeList.set(list));
  }

  onNameInput(val: string): void {
    this.form.patchValue({ name: val, slug: toSlug(val) });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ name: '', slug: '', description: '', parent_id: null, is_active: true });
    this.showModal.set(true);
  }

  openEdit(c: Category): void {
    this.editingId.set(c.id);
    this.serverErrors.set({});
    this.form.patchValue({
      name:        c.name,
      slug:        c.slug,
      description: c.description ?? '',
      parent_id:   c.parent_id ?? null,
      is_active:   c.is_active,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue();
    const body: Partial<Category> = {
      name:        raw.name!,
      slug:        raw.slug!,
      description: raw.description ?? undefined,
      parent_id:   raw.parent_id ?? null,
      is_active:   raw.is_active ?? true,
    };
    const id   = this.editingId();
    const req$ = id ? this.service.update(id, body) : this.service.create(body);

    req$.subscribe({
      next: saved => {
        this.categories.update(list =>
          id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]
        );
        this.service.getActive().subscribe(list => this.activeList.set(list));
        this.showModal.set(false);
        this.saving.set(false);
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(c: Category): void {
    this.togglingId.set(c.id);
    this.service.toggleStatus(c.id).subscribe(updated => {
      this.categories.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
      this.togglingId.set(null);
    });
  }

  confirmDelete(c: Category): void { this.toDelete.set(c); }
  cancelDelete(): void              { this.toDelete.set(null); }

  doDelete(): void {
    const c = this.toDelete();
    if (!c) return;
    this.service.delete(c.id).subscribe(() => {
      this.categories.update(list => list.filter(x => x.id !== c.id));
      this.service.getActive().subscribe(list => this.activeList.set(list));
      this.toDelete.set(null);
    });
  }

  parentName(parentId: number | null | undefined): string {
    if (!parentId) return '—';
    return this.categories().find(c => c.id === parentId)?.name ?? '—';
  }
}
