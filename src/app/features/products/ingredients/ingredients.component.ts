import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators, FormArray, FormGroup } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, forkJoin } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { IngredientService } from '../../../core/services/ingredient.service';
import { RecipeService } from '../../../core/services/recipe.service';
import { ProductService } from '../../../core/services/product.service';
import { CategoryService } from '../../../core/services/category.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { InventoryStock } from '../../../core/models/inventory.model';
import { Ingredient } from '../../../core/models/ingredient.model';
import { Recipe } from '../../../core/models/recipe.model';
import { CategoryActive } from '../../../core/models/category.model';

type Tab = 'ingredients' | 'recipes';

@Component({
  selector: 'app-ingredients',
  standalone: true,
  imports: [ReactiveFormsModule, FormsModule],
  templateUrl: './ingredients.component.html',
  styleUrl: './ingredients.component.scss',
})
export class IngredientsComponent implements OnInit, OnDestroy {
  private fb                = inject(FormBuilder);
  private ingredientService = inject(IngredientService);
  private recipeService     = inject(RecipeService);
  private productService    = inject(ProductService);
  private categoryService   = inject(CategoryService);
  private inventoryService  = inject(InventoryService);

  activeTab      = signal<Tab>('recipes');
  productCount   = signal(0);
  categories     = signal<CategoryActive[]>([]);
  inventoryProducts = signal<InventoryStock[]>([]);

  // ── Ingredientes ──
  ingredients    = signal<Ingredient[]>([]);
  ingLoading     = signal(true);
  ingCurrentPage = signal(1);
  ingLastPage    = signal(1);
  ingTotal       = signal(0);
  ingPerPage     = signal(20);
  ingFilterText  = signal('');
  showIngModal   = signal(false);
  editingIngId   = signal<number | null>(null);
  savingIng      = signal(false);
  togglingIngId  = signal<number | null>(null);
  toDeleteIng    = signal<Ingredient | null>(null);
  ingServerErrors = signal<Record<string, string[]>>({});

  ingPages = computed(() => {
    const last = this.ingLastPage(), current = this.ingCurrentPage(), delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) range.push(i);
    return range;
  });
  ingFrom = computed(() => this.ingTotal() === 0 ? 0 : (this.ingCurrentPage() - 1) * this.ingPerPage() + 1);
  ingTo   = computed(() => Math.min(this.ingCurrentPage() * this.ingPerPage(), this.ingTotal()));

  ingForm = this.fb.group({
    name:        ['', Validators.required],
    unit:        ['', Validators.required],
    cost:        [0, Validators.required],
    sku:         [''],
    category_id: [null as number | null],
    is_active:   [true],
  });

  // ── Recetas ──
  recipes        = signal<Recipe[]>([]);
  recLoading     = signal(true);
  recCurrentPage = signal(1);
  recLastPage    = signal(1);
  recTotal       = signal(0);
  recPerPage     = signal(20);
  recFilterText  = signal('');
  showRecModal   = signal(false);
  editingRecId   = signal<number | null>(null);
  savingRec      = signal(false);
  togglingRecId  = signal<number | null>(null);
  toDeleteRec    = signal<Recipe | null>(null);
  recServerErrors = signal<Record<string, string[]>>({});

  recPages = computed(() => {
    const last = this.recLastPage(), current = this.recCurrentPage(), delta = 2;
    const range: number[] = [];
    for (let i = Math.max(1, current - delta); i <= Math.min(last, current + delta); i++) range.push(i);
    return range;
  });
  recFrom = computed(() => this.recTotal() === 0 ? 0 : (this.recCurrentPage() - 1) * this.recPerPage() + 1);
  recTo   = computed(() => Math.min(this.recCurrentPage() * this.recPerPage(), this.recTotal()));

  recForm = this.fb.group({
    name:        ['', Validators.required],
    description: [''],
    is_active:   [true],
    ingredients: this.fb.array([]),
  });

  get recIngredients(): FormArray { return this.recForm.get('ingredients') as FormArray; }

  // ── Import ingredientes ──
  ingSelectedFile   = signal<File | null>(null);
  ingFileError      = signal<string | null>(null);
  ingImporting      = signal(false);
  ingImportResult   = signal<any | null>(null);
  ingDownloading    = signal(false);

  // ── Import recetas ──
  recSelectedFile   = signal<File | null>(null);
  recFileError      = signal<string | null>(null);
  recImporting      = signal(false);
  recImportResult   = signal<any | null>(null);
  recDownloading    = signal(false);

  toast = signal<{ message: string; type: 'success' | 'error' } | null>(null);
  private toastTimer: any;

  private ingSearch$ = new Subject<string>();
  private recSearch$ = new Subject<string>();
  private sub = new Subscription();

  ngOnInit(): void {
    forkJoin({
      count:      this.productService.getCount(),
      categories: this.categoryService.getActive(),
    }).subscribe(({ count, categories }) => {
      this.productCount.set(count);
      this.categories.set(categories);
    });

    this.inventoryService.getStock().subscribe(list => this.inventoryProducts.set(list));

    this.sub.add(this.ingSearch$.pipe(debounceTime(400), distinctUntilChanged()).subscribe(() => this.searchIngredients(1)));
    this.sub.add(this.recSearch$.pipe(debounceTime(400), distinctUntilChanged()).subscribe(() => this.searchRecipes(1)));

    this.searchIngredients(1);
    this.searchRecipes(1);
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
    clearTimeout(this.toastTimer);
  }

  setTab(tab: Tab): void { this.activeTab.set(tab); }

  // ── Ingredientes métodos ──
  searchIngredients(page = 1): void {
    this.ingLoading.set(true);
    this.ingredientService.search(this.ingFilterText() || undefined, page).subscribe({
      next: res => {
        this.ingredients.set(res.data ?? []);
        this.ingCurrentPage.set(res.current_page);
        this.ingLastPage.set(res.last_page);
        this.ingTotal.set(res.total);
        this.ingPerPage.set(res.per_page);
        this.ingLoading.set(false);
      },
      error: () => this.ingLoading.set(false),
    });
  }

  onIngTextInput(val: string): void { this.ingFilterText.set(val); this.ingSearch$.next(val); }
  goToIngPage(page: number): void { if (page >= 1 && page <= this.ingLastPage()) this.searchIngredients(page); }

  openCreateIng(): void {
    if (!this.productCount()) return;
    this.editingIngId.set(null);
    this.ingServerErrors.set({});
    this.ingForm.reset({ name: '', unit: '', cost: 0, sku: '', category_id: null, is_active: true });
    this.showIngModal.set(true);
  }

  openEditIng(item: Ingredient): void {
    this.editingIngId.set(item.id);
    this.ingServerErrors.set({});
    this.ingForm.patchValue({
      name: item.name, unit: item.unit, cost: item.cost,
      sku: item.sku ?? '', category_id: item.category_id ?? null, is_active: item.is_active,
    });
    this.showIngModal.set(true);
  }

  closeIngModal(): void { this.showIngModal.set(false); }

  saveIng(): void {
    if (this.ingForm.invalid) return;
    this.savingIng.set(true);
    this.ingServerErrors.set({});
    const body = this.ingForm.getRawValue();
    const id   = this.editingIngId();
    const req$ = id ? this.ingredientService.update(id, body as any) : this.ingredientService.create(body as any);
    req$.subscribe({
      next: saved => {
        this.ingredients.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showIngModal.set(false);
        this.savingIng.set(false);
        this.showToast(id ? 'Ingrediente actualizado' : 'Ingrediente creado', 'success');
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) this.ingServerErrors.set(err.error.errors);
        else this.showToast('Error al guardar el ingrediente', 'error');
        this.savingIng.set(false);
      },
    });
  }

  ingFieldError(field: string): string | null {
    const e = this.ingServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  toggleIngStatus(item: Ingredient): void {
    this.togglingIngId.set(item.id);
    this.ingredientService.toggleStatus(item.id).subscribe({
      next: updated => {
        this.ingredients.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
        this.togglingIngId.set(null);
      },
      error: () => this.togglingIngId.set(null),
    });
  }

  confirmDeleteIng(item: Ingredient): void { this.toDeleteIng.set(item); }
  cancelDeleteIng(): void                  { this.toDeleteIng.set(null); }

  doDeleteIng(): void {
    const item = this.toDeleteIng();
    if (!item) return;
    this.ingredientService.delete(item.id).subscribe({
      next: () => {
        this.ingredients.update(list => list.filter(x => x.id !== item.id));
        this.toDeleteIng.set(null);
        this.showToast('Ingrediente eliminado', 'success');
      },
      error: () => { this.toDeleteIng.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  // ── Recetas métodos ──
  searchRecipes(page = 1): void {
    this.recLoading.set(true);
    this.recipeService.search(this.recFilterText() || undefined, page).subscribe({
      next: res => {
        this.recipes.set(res.data ?? []);
        this.recCurrentPage.set(res.current_page);
        this.recLastPage.set(res.last_page);
        this.recTotal.set(res.total);
        this.recPerPage.set(res.per_page);
        this.recLoading.set(false);
      },
      error: () => this.recLoading.set(false),
    });
  }

  onRecTextInput(val: string): void { this.recFilterText.set(val); this.recSearch$.next(val); }
  goToRecPage(page: number): void { if (page >= 1 && page <= this.recLastPage()) this.searchRecipes(page); }

  openCreateRec(): void {
    this.editingRecId.set(null);
    this.recServerErrors.set({});
    this.recForm.reset({ name: '', description: '', is_active: true });
    this.recIngredients.clear();
    this.addRecIngredient();
    this.showRecModal.set(true);
  }

  openEditRec(recipe: Recipe): void {
    this.editingRecId.set(recipe.id);
    this.recServerErrors.set({});
    this.recLoading.set(true);
    this.recipeService.getById(recipe.id).subscribe(full => {
      this.recForm.patchValue({ name: full.name, description: full.description ?? '', is_active: full.is_active });
      this.recIngredients.clear();
      if (full.ingredients?.length) {
        full.ingredients.forEach(i => this.recIngredients.push(this.newRecIngRow(i.product_id, i.quantity, i.unit, i.total)));
      } else {
        this.addRecIngredient();
      }
      this.recLoading.set(false);
      this.showRecModal.set(true);
    });
  }

  closeRecModal(): void { this.showRecModal.set(false); }

  newRecIngRow(product_id = null as number | null, quantity = 0, unit = '', total = 0): FormGroup {
    return this.fb.group({
      product_id: [product_id ? +product_id : null, Validators.required],
      quantity:   [quantity, Validators.required],
      unit:       [unit, Validators.required],
      total:      [total],
    });
  }

  addRecIngredient(): void { this.recIngredients.push(this.newRecIngRow()); }
  removeRecIngredient(i: number): void { if (this.recIngredients.length > 1) this.recIngredients.removeAt(i); }

  onRecIngredientChange(index: number, productId: any): void {
    const inv = this.inventoryProducts().find(i => i.product_id === +productId);
    if (!inv) return;
    const row = this.recIngredients.at(index);
    const qty = +row.get('quantity')?.value || 0;
    const cost = +inv.average_cost || 0;
    row.patchValue({ unit: (inv as any).unit ?? '', total: +(qty * cost).toFixed(2) });
  }

  onRecQuantityChange(index: number, qty: any): void {
    const row = this.recIngredients.at(index);
    const productId = row.get('product_id')?.value;
    const inv = this.inventoryProducts().find(i => i.product_id === +productId);
    if (!inv) return;
    const cost = +inv.average_cost || 0;
    row.patchValue({ total: +(+qty * cost).toFixed(2) });
  }

  saveRec(): void {
    if (this.recForm.invalid) return;
    this.savingRec.set(true);
    this.recServerErrors.set({});
    const raw  = this.recForm.getRawValue();
    const body = {
      ...raw,
      ingredients: raw.ingredients.map((i: any) => ({
        product_id: +i.product_id,
        quantity: i.quantity,
        unit: i.unit,
        total: i.total,
      })),
    };
    const id   = this.editingRecId();
    const req$ = id ? this.recipeService.update(id, body) : this.recipeService.create(body);
    req$.subscribe({
      next: saved => {
        this.recipes.update(list => id ? list.map(x => x.id === id ? { ...x, ...saved } : x) : [...list, saved]);
        this.showRecModal.set(false);
        this.savingRec.set(false);
        this.showToast(id ? 'Receta actualizada' : 'Receta creada', 'success');
        this.searchRecipes(this.recCurrentPage());
      },
      error: err => {
        if (err?.status === 422 && err?.error?.errors) {
          const raw: Record<string, string[]> = err.error.errors;
          const normalized: Record<string, string[]> = {};
          for (const key of Object.keys(raw)) {
            const mapped = key.replace(/\.ingredient_id$/, '.product_id').replace(/\.inventory_detail_id$/, '.product_id');
            normalized[mapped] = raw[key];
          }
          this.recServerErrors.set(normalized);
        } else {
          this.showToast(`Error ${err?.status}: ${err?.error?.message ?? 'Error al guardar la receta'}`, 'error');
        }
        this.savingRec.set(false);
      },
    });
  }

  recFieldError(field: string): string | null {
    const e = this.recServerErrors()[field];
    return e?.length ? e[0] : null;
  }

  recIngFieldError(index: number, field: string): string | null {
    return this.recFieldError(`ingredients.${index}.${field}`);
  }

  toggleRecStatus(recipe: Recipe): void {
    this.togglingRecId.set(recipe.id);
    this.recipeService.toggleStatus(recipe.id).subscribe({
      next: updated => {
        this.recipes.update(list => list.map(x => x.id === updated.id ? { ...x, is_active: updated.is_active } : x));
        this.togglingRecId.set(null);
      },
      error: () => this.togglingRecId.set(null),
    });
  }

  confirmDeleteRec(recipe: Recipe): void { this.toDeleteRec.set(recipe); }
  cancelDeleteRec(): void                { this.toDeleteRec.set(null); }

  doDeleteRec(): void {
    const recipe = this.toDeleteRec();
    if (!recipe) return;
    this.recipeService.delete(recipe.id).subscribe({
      next: () => {
        this.recipes.update(list => list.filter(x => x.id !== recipe.id));
        this.toDeleteRec.set(null);
        this.showToast('Receta eliminada', 'success');
      },
      error: () => { this.toDeleteRec.set(null); this.showToast('Error al eliminar', 'error'); },
    });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ message, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 5000);
  }

  closeToast(): void { clearTimeout(this.toastTimer); this.toast.set(null); }

  // ── Import helpers ──
  private validateFile(file: File): string | null {
    const allowed = ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv'];
    const validExt = file.name.endsWith('.xlsx') || file.name.endsWith('.xls') || file.name.endsWith('.csv');
    if (!allowed.includes(file.type) && !validExt) return 'Solo se permiten archivos .xlsx, .xls o .csv';
    if (file.size > 5 * 1024 * 1024) return 'El archivo no debe superar 5MB';
    return null;
  }

  // ── Ingredientes import ──
  onIngFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const err = this.validateFile(file);
    this.ingFileError.set(err);
    this.ingSelectedFile.set(err ? null : file);
    this.ingImportResult.set(null);
  }

  clearIngFile(): void {
    this.ingSelectedFile.set(null);
    this.ingFileError.set(null);
    this.ingImportResult.set(null);
    const el = document.getElementById('ing-file-input') as HTMLInputElement;
    if (el) el.value = '';
  }

  submitIngImport(): void {
    const file = this.ingSelectedFile();
    if (!file) return;
    this.ingImporting.set(true);
    this.ingredientService.bulkImport(file).subscribe({
      next: result => {
        this.ingImportResult.set(result);
        this.ingImporting.set(false);
        this.clearIngFile();
        this.searchIngredients(1);
        this.showToast(result.message ?? 'Importación completada', 'success');
      },
      error: err => {
        this.ingImporting.set(false);
        this.showToast(err?.error?.message ?? 'Error al importar', 'error');
      },
    });
  }

  downloadIngTemplate(): void {
    this.ingDownloading.set(true);
    this.ingredientService.downloadTemplate().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'plantilla_ingredientes.xlsx'; a.click();
        URL.revokeObjectURL(url);
        this.ingDownloading.set(false);
      },
      error: () => { this.ingDownloading.set(false); this.showToast('Error al descargar plantilla', 'error'); },
    });
  }

  // ── Recetas import ──
  onRecFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const err = this.validateFile(file);
    this.recFileError.set(err);
    this.recSelectedFile.set(err ? null : file);
    this.recImportResult.set(null);
  }

  clearRecFile(): void {
    this.recSelectedFile.set(null);
    this.recFileError.set(null);
    this.recImportResult.set(null);
    const el = document.getElementById('rec-file-input') as HTMLInputElement;
    if (el) el.value = '';
  }

  submitRecImport(): void {
    const file = this.recSelectedFile();
    if (!file) return;
    this.recImporting.set(true);
    this.recipeService.bulkImport(file).subscribe({
      next: result => {
        this.recImportResult.set(result);
        this.recImporting.set(false);
        this.clearRecFile();
        this.searchRecipes(1);
        this.showToast(result.message ?? 'Importación completada', 'success');
      },
      error: err => {
        this.recImporting.set(false);
        this.showToast(err?.error?.message ?? 'Error al importar', 'error');
      },
    });
  }

  downloadRecTemplate(): void {
    this.recDownloading.set(true);
    this.recipeService.downloadTemplate().subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'plantilla_recetas.xlsx'; a.click();
        URL.revokeObjectURL(url);
        this.recDownloading.set(false);
      },
      error: () => { this.recDownloading.set(false); this.showToast('Error al descargar plantilla', 'error'); },
    });
  }
}
