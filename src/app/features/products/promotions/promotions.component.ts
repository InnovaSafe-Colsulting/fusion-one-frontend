import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, map } from 'rxjs/operators';
import { PromotionService } from '../../../core/services/promotion.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { CategoryService } from '../../../core/services/category.service';
import { CategoryActive } from '../../../core/models/category.model';
import { Promotion, PromotionType } from '../../../core/models/promotion.model';

@Component({
  selector: 'app-promotions',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './promotions.component.html',
  styleUrl: './promotions.component.scss',
})
export class PromotionsComponent implements OnInit, OnDestroy {
  private fb               = inject(FormBuilder);
  private promotionService = inject(PromotionService);
  private productService   = inject(ProductService);
  private categoryService  = inject(CategoryService);

  promotions     = signal<Promotion[]>([]);
  loading        = signal(true);
  currentPage    = signal(1);
  lastPage       = signal(1);
  total          = signal(0);
  perPage        = signal(20);
  filterText     = signal('');
  filterType     = signal('');
  categories         = signal<CategoryActive[]>([]);
  activeProducts     = signal<ActiveProduct[]>([]);
  productsLoading    = signal(false);
  selectedCategoryId = signal<number | null>(null);
  selectedProductIds = signal<number[]>([]);

  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  togglingId   = signal<number | null>(null);
  toDelete     = signal<Promotion | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  readonly typeLabels: Record<PromotionType, string> = {
    percentage:   '% Porcentaje',
    fixed:        '$ Monto fijo',
    '2x1':        '2×1',
    free_product: 'Producto gratis',
  };

  readonly typeOptions: { value: PromotionType; label: string }[] = [
    { value: 'percentage',   label: '% Porcentaje' },
    { value: 'fixed',        label: '$ Monto fijo' },
    { value: '2x1',          label: '2×1' },
    { value: 'free_product', label: 'Producto gratis' },
  ];

  pages = computed(() => {
    const last = this.lastPage(), current = this.currentPage(), delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) range.push(i);
    return range;
  });
  from = computed(() => this.total() === 0 ? 0 : (this.currentPage() - 1) * this.perPage() + 1);
  to   = computed(() => Math.min(this.currentPage() * this.perPage(), this.total()));

  selectedProductsPreview = computed(() => {
    const ids   = this.selectedProductIds();
    const type  = this.form.get('type')?.value;
    const value = +(this.form.get('value_discount')?.value ?? 0);
    if (!ids.length || (type !== 'percentage' && type !== 'fixed')) return [];
    return this.activeProducts()
      .filter(p => ids.includes(p.id))
      .map(p => {
        const original = +p.price;
        const discount = type === 'percentage' ? original * value / 100 : value;
        const final    = Math.max(0, original - discount);
        return { id: p.id, name: p.name, original, discount, final };
      });
  });

  needsValue = computed(() => {
    const t = this.form.get('type')?.value;
    return t === 'percentage' || t === 'fixed';
  });

  private generateSlug(name: string): string {
    return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }

  form = this.fb.group({
    name:            ['', Validators.required],
    description:     [''],
    type:            ['percentage' as PromotionType, Validators.required],
    value_discount:  [0],
    max_amount:      [null as number | null],
    min_order_total: [null as number | null],
    valid_from:      ['', Validators.required],
    valid_until:     ['', Validators.required],
    status:          [true],
  });

  private search$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    this.categoryService.getActive().subscribe(list => this.categories.set(list));
    this.loadProducts(null);
    this.sub.add(this.search$.pipe(debounceTime(400), distinctUntilChanged()).subscribe(() => this.search(1)));
    this.search(1);
  }

  ngOnDestroy(): void { this.sub.unsubscribe(); clearTimeout(this.toastTimer); }

  search(page = 1): void {
    this.loading.set(true);
    this.promotionService.search(
      { name: this.filterText() || undefined, type: this.filterType() || undefined },
      page
    ).pipe(
      switchMap(res => {
        if (!res.data?.length) return of(res);
        return forkJoin(res.data.map(p => this.promotionService.getById(p.id))).pipe(
          map(full => ({ ...res, data: full }))
        );
      })
    ).subscribe({
      next: res => {
        this.promotions.set(res.data ?? []);
        this.currentPage.set(res.current_page);
        this.lastPage.set(res.last_page);
        this.total.set(res.total);
        this.perPage.set(res.per_page);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  onTextInput(val: string): void  { this.filterText.set(val); this.search$.next(val); }
  onTypeFilter(val: string): void { this.filterType.set(val); this.search(1); }
  goToPage(page: number): void    { if (page >= 1 && page <= this.lastPage()) this.search(page); }

  loadProducts(categoryId: number | null): void {
    this.productsLoading.set(true);
    this.productService.getActive(categoryId ?? undefined).subscribe(list => {
      this.activeProducts.set(list);
      this.productsLoading.set(false);
    });
  }

  onCategoryChange(val: number | null): void {
    this.selectedCategoryId.set(val);
    this.loadProducts(val);
  }

  toDatetimeLocal(iso: string): string {
    if (!iso) return '';
    return iso.replace('T', 'T').slice(0, 16);
  }

  openCreate(): void {
    this.editingId.set(null);
    this.serverErrors.set({});
    this.selectedProductIds.set([]);
    this.selectedCategoryId.set(null);
    this.loadProducts(null);
    this.form.reset({ name: '', description: '', type: 'percentage', value_discount: 0, max_amount: null, min_order_total: null, valid_from: '', valid_until: '', status: true });
    this.showModal.set(true);
  }

  openEdit(promo: Promotion): void {
    this.editingId.set(promo.id);
    this.serverErrors.set({});
    this.selectedCategoryId.set(null);
    this.loadProducts(null);
    this.loading.set(true);
    this.promotionService.getById(promo.id).subscribe(full => {
      this.form.patchValue({
        name:            full.name,
        description:     full.description ?? '',
        type:            full.type,
        value_discount:  +full.value,
        max_amount:      full.max_amount ?? null,
        min_order_total: full.min_order_total ?? null,
        valid_from:      this.toDatetimeLocal(full.starts_at),
        valid_until:     this.toDatetimeLocal(full.ends_at),
        status:          full.is_active,
      });
      this.selectedProductIds.set(full.products?.map(p => p.id) ?? []);
      this.loading.set(false);
      this.showModal.set(true);
    });
  }

  closeModal(): void { this.showModal.set(false); }

  isProductSelected(id: number): boolean {
    return this.selectedProductIds().includes(id);
  }

  toggleProduct(id: number): void {
    this.selectedProductIds.update(ids =>
      ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]
    );
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const raw = this.form.getRawValue();
    const promoBody: any = {
      name:            raw.name,
      description:     raw.description,
      type:            raw.type,
      value:           this.needsValue() ? +raw.value_discount! : 0,
      max_amount:      raw.max_amount ?? null,
      min_order_total: raw.min_order_total ?? null,
      starts_at:       raw.valid_from?.replace('T', ' ') + ':00',
      ends_at:         raw.valid_until?.replace('T', ' ') + ':00',
      is_active:       raw.status,
      products:        this.selectedProductIds(),
    };
    const id   = this.editingId();
    const req$ = id ? this.promotionService.update(id, promoBody) : this.promotionService.create(promoBody);
    req$.subscribe({
      next: (saved) => {
        const promoId = saved?.id ?? id;
        const preview = this.selectedProductsPreview();
        const discountBody = {
          name:            raw.name,
          description:     raw.description,
          type:            raw.type,
          value_discount:  promoBody.value,
          slug:            this.generateSlug(raw.name ?? ''),
          max_amount:      raw.max_amount ?? null,
          min_order_total: raw.min_order_total ?? null,
          valid_from:      raw.valid_from?.slice(0, 10),
          valid_until:     raw.valid_until?.slice(0, 10),
          status:          raw.status,
          products:        preview.length
            ? preview.map(p => ({ product_id: p.id, original_price: p.original, discounted_price: p.final }))
            : this.selectedProductIds().map(id => ({ product_id: id, original_price: 0, discounted_price: 0 })),
        };
        this.promotionService.saveDiscounts(discountBody).subscribe({
          next: () => this.afterSave(id),
          error: err => {
            if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
            else this.showToast('Error al guardar descuentos', 'error');
            this.saving.set(false);
          },
        });
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) {
          const errs = err.error.errors;
          if (errs.value) { errs.value_discount = errs.value; delete errs.value; }
          this.serverErrors.set(errs);
        } else this.showToast('Error al guardar la promoción', 'error');
        this.saving.set(false);
      },
    });
  }

  private afterSave(id: number | null): void {
    this.showModal.set(false);
    this.saving.set(false);
    this.showToast(id ? 'Promoción actualizada' : 'Promoción creada', 'success');
    this.search(this.currentPage());
  }

  fieldError(field: string): string | null {
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(promo: Promotion): void {
    this.togglingId.set(promo.id);
    this.promotionService.toggleStatus(promo.id).subscribe({
      next: updated => {
        const newStatus = updated?.is_active ?? !promo.is_active;
        this.promotions.update(list => list.map(x => x.id === promo.id ? { ...x, is_active: newStatus } : x));
        this.togglingId.set(null);
      },
      error: () => this.togglingId.set(null),
    });
  }

  confirmDelete(promo: Promotion): void { this.toDelete.set(promo); }
  cancelDelete(): void                  { this.toDelete.set(null); }

  doDelete(): void {
    const promo = this.toDelete();
    if (!promo) return;
    this.promotionService.delete(promo.id).subscribe({
      next: () => {
        this.promotions.update(list => list.filter(x => x.id !== promo.id));
        this.toDelete.set(null);
        this.showToast('Promoción eliminada', 'success');
      },
      error: () => { this.toDelete.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  formatCurrency(val: string | number): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val || 0);
  }

  formatDate(iso: string): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }
}
