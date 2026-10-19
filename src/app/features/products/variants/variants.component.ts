import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { VariantService } from '../../../core/services/variant.service';
import { ProductService } from '../../../core/services/product.service';
import { Variant } from '../../../core/models/variant.model';

interface ProductOption { id: number; name: string; }

@Component({
  selector: 'app-variants',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './variants.component.html',
  styleUrl: './variants.component.scss',
})
export class VariantsComponent implements OnInit, OnDestroy {
  private fb             = inject(FormBuilder);
  private variantService = inject(VariantService);
  private productService = inject(ProductService);

  variants     = signal<Variant[]>([]);
  products     = signal<ProductOption[]>([]);
  loading      = signal(true);
  showModal    = signal(false);
  editingId    = signal<number | null>(null);
  saving       = signal(false);
  togglingId   = signal<number | null>(null);
  toDelete     = signal<Variant | null>(null);
  serverErrors = signal<Record<string, string[]>>({});

  currentPage = signal(1);
  lastPage    = signal(1);
  total       = signal(0);
  perPage     = signal(20);
  downloading = signal(false);
  importing   = signal(false);
  selectedFile = signal<File | null>(null);
  fileError   = signal<string | null>(null);

  toast      = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  filterText      = signal('');
  filterProductId = signal<number | null>(null);

  pages = computed(() => {
    const last = this.lastPage(), current = this.currentPage(), delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) range.push(i);
    return range;
  });

  fromRecord = computed(() => this.total() === 0 ? 0 : (this.currentPage() - 1) * this.perPage() + 1);
  toRecord   = computed(() => Math.min(this.currentPage() * this.perPage(), this.total()));

  private textSearch$ = new Subject<string>();
  private sub = new Subscription();

  form = this.fb.group({
    product_id: [null as number | null, Validators.required],
    name:       ['', Validators.required],
    sku:        ['', Validators.required],
    price:      [0, Validators.required],
    cost:       [0],
    barcode:    [''],
    is_active:  [true],
  });

  ngOnInit(): void {
    this.loadProducts();
    this.sub.add(
      this.textSearch$.pipe(debounceTime(400), distinctUntilChanged())
        .subscribe(() => this.search(1))
    );
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    clearTimeout(this.toastTimer);
  }

  private loadProducts(): void {
    this.productService.searchProducts({}, 1).subscribe(res => {
      this.products.set(res.data.map(p => ({ id: p.id, name: p.name })));
      console.log("this.products");
      console.log(res.data);
      
      this.search(1);
    });
  }

  search(page = 1): void {
    this.loading.set(true);
    this.variantService.search({
      name:       this.filterText() || undefined,
      product_id: this.filterProductId(),
    }, page).subscribe({
      next: res => {
        this.variants.set(res.data ?? []);
        this.currentPage.set(res.current_page);
        this.lastPage.set(res.last_page);
        this.total.set(res.total);
        this.perPage.set(res.per_page);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.lastPage()) return;
    this.search(page);
  }

  onTextInput(val: string): void {
    this.filterText.set(val);
    this.textSearch$.next(val);
  }

  getProductName(productId: number): string {
    return this.products().find(p => p.id === productId)?.name ?? '—';
  }

  onProductChange(val: any): void {
    this.filterProductId.set(val ? +val : null);
    this.search(1);
  }

  onSelectChange(): void { this.search(1); }

  clearFilters(): void {
    this.filterText.set('');
    this.filterProductId.set(null);
    this.search(1);
  }

  openCreate(): void {
    if (!this.products().length) {
      this.showToast('No hay productos para crear variantes', 'error');
      return;
    }
    this.editingId.set(null);
    this.serverErrors.set({});
    this.form.reset({ product_id: null, name: '', sku: '', price: 0, cost: 0, barcode: '', is_active: true });
    this.showModal.set(true);
  }

  openEdit(v: Variant): void {
    this.editingId.set(v.id);
    this.serverErrors.set({});
    this.form.patchValue({
      product_id: v.product_id,
      name:       v.name,
      sku:        v.sku,
      price:      v.price,
      cost:       v.cost,
      barcode:    v.barcode ?? '',
      is_active:  v.is_active,
    });
    this.showModal.set(true);
  }

  closeModal(): void { this.showModal.set(false); }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.serverErrors.set({});
    const body = this.form.getRawValue();
    const id   = this.editingId();
    const req$ = id ? this.variantService.update(id, body as any) : this.variantService.create(body as any);

    req$.subscribe({
      next: saved => {
        this.variants.update(list =>
          id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]
        );
        this.showModal.set(false);
        this.saving.set(false);
        this.showToast(id ? 'Variante actualizada correctamente' : 'Variante creada correctamente', 'success');
        this.search(this.currentPage());
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.serverErrors.set(err.error.errors);
        else this.showToast('Error al guardar la variante', 'error');
        this.saving.set(false);
      },
    });
  }

  fieldError(field: string): string | null {
    const e = this.serverErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleStatus(v: Variant): void {
    this.togglingId.set(v.id);
    this.variantService.toggleStatus(v.id).subscribe({
      next: updated => {
        this.variants.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
        this.togglingId.set(null);
      },
      error: () => this.togglingId.set(null),
    });
  }

  confirmDelete(v: Variant): void { this.toDelete.set(v); }
  cancelDelete(): void            { this.toDelete.set(null); }

  doDelete(): void {
    const v = this.toDelete();
    if (!v) return;
    this.variantService.delete(v.id).subscribe({
      next: () => {
        this.variants.update(list => list.filter(x => x.id !== v.id));
        this.toDelete.set(null);
        this.showToast('Variante eliminada correctamente', 'success');
        this.search(this.currentPage());
      },
      error: () => {
        this.toDelete.set(null);
        this.showToast('Error al eliminar la variante', 'error');
      },
    });
  }

  downloadTemplate(): void {
    this.downloading.set(true);
    this.variantService.downloadTemplate().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a   = document.createElement('a');
        a.href = url; a.download = 'plantilla_variantes.xlsx'; a.click();
        URL.revokeObjectURL(url);
        this.downloading.set(false);
      },
      error: () => this.downloading.set(false),
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file  = input.files?.[0];
    if (!file) return;
    const allowed = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel',
    ];
    if (!allowed.includes(file.type) && !file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      this.fileError.set('Solo se permiten archivos Excel (.xlsx, .xls)');
      input.value = '';
      return;
    }
    this.fileError.set(null);
    this.selectedFile.set(file);
  }

  clearSelectedFile(): void {
    this.selectedFile.set(null);
    const input = document.getElementById('variant-file-input') as HTMLInputElement;
    if (input) input.value = '';
  }

  submitImport(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.importing.set(true);
    this.variantService.bulkImport(file).subscribe({
      next: result => {
        this.importing.set(false);
        this.clearSelectedFile();
        this.showToast(result.message, 'success');
        this.search(1);
      },
      error: () => {
        this.importing.set(false);
        this.clearSelectedFile();
        this.showToast('Error al importar el archivo', 'error');
      },
    });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void {
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }
}
