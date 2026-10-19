import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { ProductService } from '../../../core/services/product.service';
import { CategoryService } from '../../../core/services/category.service';
import { ProductTypeService } from '../../../core/services/product-type.service';
import { Product } from '../../../core/models/product.model';
import { CategoryActive } from '../../../core/models/category.model';
import { ProductType } from '../../../core/models/product-type.model';

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './product-list.component.html',
  styleUrl: './product-list.component.scss',
})
export class ProductListComponent implements OnInit, OnDestroy {
  private productService     = inject(ProductService);
  private categoryService    = inject(CategoryService);
  private productTypeService = inject(ProductTypeService);
  private router             = inject(Router);

  products        = signal<Product[]>([]);
  categories      = signal<CategoryActive[]>([]);
  productTypes    = signal<ProductType[]>([]);
  loading         = signal(true);
  productToDelete = signal<Product | null>(null);
  importing       = signal(false);
  selectedFile    = signal<File | null>(null);
  downloading     = signal(false);
  fileError       = signal<string | null>(null);
  toast           = signal<string | null>(null);
  private toastTimer: any;

  currentPage = signal(1);
  lastPage    = signal(1);
  total       = signal(0);
  perPage     = signal(20);

  pages = computed(() => {
    const last    = this.lastPage();
    const current = this.currentPage();
    const delta   = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) {
      range.push(i);
    }
    return range;
  });

  fromRecord = computed(() => this.total() === 0 ? 0 : (this.currentPage() - 1) * this.perPage() + 1);
  toRecord   = computed(() => Math.min(this.currentPage() * this.perPage(), this.total()));

  filterText       = signal('');
  filterCategoryId = signal<number | null>(null);
  filterTypeId     = signal<number | null>(null);

  private textSearch$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    this.categoryService.getActive().subscribe(list => this.categories.set(Array.isArray(list) ? list : []));
    this.productTypeService.getAll().subscribe(list => this.productTypes.set(Array.isArray(list) ? list : []));

    this.sub.add(
      this.textSearch$.pipe(debounceTime(400), distinctUntilChanged())
        .subscribe(() => this.search(1))
    );

    this.search(1);
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    clearTimeout(this.toastTimer);
  }

  onTextInput(val: string): void {
    this.filterText.set(val);
    this.textSearch$.next(val);
  }

  onSelectChange(): void { this.search(1); }

  search(page = 1): void {
    this.loading.set(true);
    this.productService.searchProducts({
      name:            this.filterText() || undefined,
      category_id:     this.filterCategoryId(),
      type_product_id: this.filterTypeId(),
    }, page).subscribe(res => {
      this.products.set(res.data);
      this.currentPage.set(res.current_page);
      this.lastPage.set(res.last_page);
      this.total.set(res.total);
      this.perPage.set(res.per_page);
      this.loading.set(false);
    });
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.lastPage()) return;
    this.search(page);
  }

  clearFilters(): void {
    this.filterText.set('');
    this.filterCategoryId.set(null);
    this.filterTypeId.set(null);
    this.search(1);
  }

  toggleStatus(product: Product): void {
    this.productService.toggleStatus(product.id, !product.is_active).subscribe(updated => {
      this.products.update(list => list.map(p => p.id === updated.id ? updated : p));
    });
  }

  goCreate(): void         { this.router.navigate(['/products/new']); }
  goEdit(id: number): void { this.router.navigate(['/products/edit', id]); }

  downloadTemplate(): void {
    this.downloading.set(true);
    this.productService.downloadTemplate().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a   = document.createElement('a');
        a.href     = url;
        a.download = 'plantilla_productos.xlsx';
        a.click();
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
    const input = document.getElementById('bulk-file-input') as HTMLInputElement;
    if (input) input.value = '';
  }

  submitImport(): void {
    const file = this.selectedFile();
    if (!file) return;
    this.importing.set(true);
    this.productService.bulkImport(file).subscribe({
      next: result => {
        this.importing.set(false);
        this.clearSelectedFile();
        this.showToast(result.message);
      },
      error: () => {
        this.importing.set(false);
        this.clearSelectedFile();
      },
    });
  }

  showToast(message: string): void {
    clearTimeout(this.toastTimer);
    this.toast.set(message);
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void {
    clearTimeout(this.toastTimer);
    this.toast.set(null);
  }

  confirmDelete(product: Product): void { this.productToDelete.set(product); }
  cancelDelete(): void                  { this.productToDelete.set(null); }

  doDelete(): void {
    const p = this.productToDelete();
    if (!p) return;
    this.productService.deleteProduct(p.id).subscribe(() => {
      this.products.update(list => list.filter(x => x.id !== p.id));
      this.productToDelete.set(null);
      this.search(this.currentPage());
    });
  }
}
