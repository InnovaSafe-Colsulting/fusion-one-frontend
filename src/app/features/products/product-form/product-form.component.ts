import { Component, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ProductService } from '../../../core/services/product.service';
import { CategoryService } from '../../../core/services/category.service';
import { Category, CategoryActive } from '../../../core/models/category.model';
import { ProductTypeService } from '../../../core/services/product-type.service';
import { ProductType } from '../../../core/models/product-type.model';

type Mode = 'create' | 'edit';

@Component({
  selector: 'app-product-form',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './product-form.component.html',
  styleUrl: './product-form.component.scss',
})
export class ProductFormComponent implements OnInit {
  private route           = inject(ActivatedRoute);
  private router          = inject(Router);
  private fb              = inject(FormBuilder);
  private productService  = inject(ProductService);
  private categoryService    = inject(CategoryService);
  private productTypeService = inject(ProductTypeService);

  mode           = signal<Mode>('create');
  loading        = signal(true);
  saving         = signal(false);
  error          = signal<string | null>(null);
  categories     = signal<CategoryActive[]>([]);
  productTypes   = signal<ProductType[]>([]);
  showEmptyModal = signal(false);

  private productId: number | null = null;

  form = this.fb.group({
    name:         ['', Validators.required],
    description:  [''],
    category_id:  [null as number | null],
    sku:          [''],
    barcode:      [''],
    type_product_id: [null as number | null],
    cost:         [0],
    price:        [0, Validators.required],
    is_active:    [true],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');

    if (id) {
      this.mode.set('edit');
      this.productId = +id;
      forkJoin({
        product:      this.productService.getProduct(this.productId),
        categories:   this.categoryService.getActive(),
        productTypes: this.productTypeService.getAll(),
      }).subscribe(({ product, categories, productTypes }) => {
        this.categories.set(categories);
        this.productTypes.set(productTypes);
        if (product) this.form.patchValue(product);
        this.loading.set(false);
      });
    } else {
      forkJoin({
        categories:   this.categoryService.getActive(),
        productTypes: this.productTypeService.getAll(),
      }).subscribe({
        next: ({ categories, productTypes }) => {
          this.categories.set(categories);
          this.productTypes.set(productTypes);
          if (!categories.length) this.form.get('category_id')!.disable();
          if (!productTypes.length) this.form.get('type_product_id')!.disable();
          if (!categories.length || !productTypes.length) this.showEmptyModal.set(true);
          this.loading.set(false);
        },
        error: (err) => {
          console.error('[ProductForm] forkJoin error:', err);
          this.loading.set(false);
        },
      });
    }
  }

  save(): void {
    if (this.form.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    const body = this.form.value;

    const request$ = this.mode() === 'edit' && this.productId
      ? this.productService.updateProduct(this.productId, body as any)
      : this.productService.createProduct(body as any);

    request$.subscribe({
      next: () => this.router.navigate(['/products']),
      error: () => {
        this.error.set('Error al guardar el producto. Intenta de nuevo.');
        this.saving.set(false);
      },
    });
  }

  cancel(): void { this.router.navigate(['/products']); }
}
