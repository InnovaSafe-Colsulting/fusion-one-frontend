import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DiscountsService, Discount } from './discounts.service';

@Component({
  selector: 'app-discounts',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './discounts.component.html',
  styleUrl: './discounts.component.scss',
})
export class DiscountsComponent implements OnInit {
  private svc = inject(DiscountsService);
  private fb  = inject(FormBuilder);

  discounts    = signal<Discount[]>([]);
  loading      = signal(true);
  saving       = signal(false);
  togglingId   = signal<number | null>(null);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  serverErrors = signal<Record<string, string[]>>({});
  toDelete     = signal<Discount | null>(null);
  toast        = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  form = this.fb.group({
    name:            ['', [Validators.required, Validators.maxLength(100)]],
    description:     [''],
    percentage:      [0, [Validators.required, Validators.min(0), Validators.max(100)]],
    slug:            ['', Validators.required],
    max_amount:      [null as number | null],
    min_order_total: [null as number | null],
    valid_from:      [null as string | null],
    valid_until:     [null as string | null],
    status:          [true],
  });

  ngOnInit(): void { this.loadAll(); }

  loadAll(): void {
    this.loading.set(true);
    this.svc.getAll().subscribe({
      next: list => { this.discounts.set(list); this.loading.set(false); },
      error: ()   => this.loading.set(false),
    });
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ name: '', description: '', percentage: 0, slug: '', max_amount: null, min_order_total: null, valid_from: null, valid_until: null, status: true });
    this.showModal.set(true);
  }

  openEdit(d: Discount): void {
    this.editingId.set(d.id);
    this.serverErrors.set({});
    this.form.patchValue({
      name:            d.name,
      description:     d.description ?? '',
      percentage:      +d.percentage,
      slug:            d.slug,
      max_amount:      d.max_amount ? +d.max_amount : null,
      min_order_total: d.min_order_total ? +d.min_order_total : null,
      valid_from:      d.valid_from ?? null,
      valid_until:     d.valid_until ?? null,
      status:          d.status,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  onNameInput(name: string): void {
    if (!this.editingId()) {
      const slug = name.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
      this.form.patchValue({ slug }, { emitEvent: false });
    }
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.serverErrors.set({});
    const raw  = this.form.getRawValue();
    const id   = this.editingId();
    const req$ = id ? this.svc.update(id, raw as any) : this.svc.create(raw as any);
    req$.subscribe({
      next: saved => {
        if (id) {
          this.discounts.update(list => list.map(d => d.id === id ? saved : d));
        } else {
          this.discounts.update(list => [...list, saved]);
        }
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Descuento actualizado' : 'Descuento creado', 'success');
      },
      error: (err: any) => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast(err?.error?.message ?? 'Error al guardar', 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const ctrl = this.form.get(field);
    if (ctrl?.invalid && ctrl?.touched) {
      if (ctrl.errors?.['required'])  return 'Este campo es requerido';
      if (ctrl.errors?.['maxlength']) return 'Máximo 100 caracteres';
      if (ctrl.errors?.['min'])       return 'Valor mínimo 0';
      if (ctrl.errors?.['max'])       return 'Valor máximo 100';
    }
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(d: Discount): void {
    this.togglingId.set(d.id);
    this.svc.toggleStatus(d.id, !d.status).subscribe({
      next: updated => {
        this.discounts.update(list => list.map(x => x.id === d.id ? { ...x, status: updated.status } : x));
        this.togglingId.set(null);
      },
      error: () => this.togglingId.set(null),
    });
  }

  confirmDelete(d: Discount): void { this.toDelete.set(d); }
  cancelDelete(): void             { this.toDelete.set(null); }

  doDelete(): void {
    const d = this.toDelete();
    if (!d) return;
    this.svc.delete(d.id).subscribe({
      next: () => {
        this.discounts.update(list => list.filter(x => x.id !== d.id));
        this.toDelete.set(null);
        this.showToast('Descuento eliminado', 'success');
      },
      error: (err: any) => {
        this.toDelete.set(null);
        this.showToast(err?.error?.message ?? 'Error al eliminar', 'error');
      },
    });
  }

  formatCurrency(val: string | number | null): string {
    if (val === null || val === undefined) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val);
  }

  formatDate(val: string | null): string {
    if (!val) return '—';
    const [y, m, d] = val.split('-');
    return `${d}/${m}/${y}`;
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
