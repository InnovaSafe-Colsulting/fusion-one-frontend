import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProductTypeService } from '../../../core/services/product-type.service';
import { ProductType } from '../../../core/models/product-type.model';
import { toSlug } from '../../../core/helpers/slug.helper';

@Component({
  selector: 'app-product-types',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './product-types.component.html',
  styleUrl: './product-types.component.scss',
})
export class ProductTypesComponent implements OnInit {
  private fb      = inject(FormBuilder);
  private service = inject(ProductTypeService);

  items        = signal<ProductType[]>([]);
  loading      = signal(true);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  togglingId   = signal<number | null>(null);
  toDelete     = signal<ProductType | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  form = this.fb.group({
    name:        ['', Validators.required],
    slug:        ['', Validators.required],
    description: [''],
    is_active:   [true],
  });

  ngOnInit(): void { this.load(); }

  private load(): void {
    this.loading.set(true);
    this.service.getAll().subscribe({
      next: list => { this.items.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  onNameInput(val: string): void {
    this.form.patchValue({ name: val, slug: toSlug(val) });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ name: '', slug: '', description: '', is_active: true });
    this.showModal.set(true);
  }

  openEdit(item: ProductType): void {
    this.editingId.set(item.id);
    this.serverErrors.set({});
    this.form.patchValue({
      name:        item.name,
      slug:        item.slug,
      description: item.description ?? '',
      is_active:   item.is_active,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue();
    const body: Partial<ProductType> = {
      name:        raw.name!,
      slug:        raw.slug!,
      description: raw.description ?? undefined,
      is_active:   raw.is_active ?? true,
    };
    const id   = this.editingId();
    const req$ = id ? this.service.update(id, body) : this.service.create(body);

    req$.subscribe({
      next: saved => {
        this.items.update(list =>
          id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]
        );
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

  toggleStatus(item: ProductType): void {
    this.togglingId.set(item.id);
    this.service.toggleStatus(item.id).subscribe(updated => {
      this.items.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
      this.togglingId.set(null);
    });
  }

  confirmDelete(item: ProductType): void { this.toDelete.set(item); }
  cancelDelete(): void                   { this.toDelete.set(null); }

  doDelete(): void {
    const item = this.toDelete();
    if (!item) return;
    this.service.delete(item.id).subscribe(() => {
      this.items.update(list => list.filter(x => x.id !== item.id));
      this.toDelete.set(null);
    });
  }
}
