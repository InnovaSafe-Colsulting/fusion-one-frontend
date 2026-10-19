import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormsModule, } from '@angular/forms';
import { DecimalPipe, DatePipe, NgClass } from '@angular/common';
import { forkJoin } from 'rxjs';
import { InventoryService } from '../../../core/services/inventory.service';
import { WarehouseService } from '../../../core/services/warehouse.service';
import { ProductService, ActiveProduct } from '../../../core/services/product.service';
import { InventoryMovement } from '../../../core/models/inventory.model';
import { Warehouse } from '../../../core/models/warehouse.model';

interface KardexRow {
  movement: InventoryMovement;
  entrada:  number;
  salida:   number;
  saldo:    number;
}

@Component({
  selector: 'app-kardex',
  standalone: true,
  imports: [FormsModule, DecimalPipe, DatePipe, NgClass],
  templateUrl: './kardex.component.html',
  styleUrl: './kardex.component.scss',
})
export class KardexComponent implements OnInit {
  private invService  = inject(InventoryService);
  private whService   = inject(WarehouseService);
  private prodService = inject(ProductService);

  products   = signal<ActiveProduct[]>([]);
  warehouses = signal<Warehouse[]>([]);
  loading    = signal(false);
  queried    = signal(false);

  // Filters
  selectedProduct   = signal<number | null>(null);
  selectedWarehouse = signal<number | null>(null);
  dateFrom          = signal<string>('');
  dateTo            = signal<string>('');

  private allMovements = signal<InventoryMovement[]>([]);

  rows = computed<KardexRow[]>(() => {
    const pid = this.selectedProduct();
    const wid = this.selectedWarehouse();
    const from = this.dateFrom();
    const to   = this.dateTo();

    let list = this.allMovements().filter(m => m.product_id === pid);

    if (wid)   list = list.filter(m => m.warehouse_id === wid);
    if (from)  list = list.filter(m => (m.created_at ?? '') >= from);
    if (to)    list = list.filter(m => (m.created_at ?? '') <= to + 'T23:59:59');

    list = [...list].sort((a, b) =>
      (a.created_at ?? '').localeCompare(b.created_at ?? '')
    );

    let saldo = 0;
    return list.map(m => {
      const qty     = +m.quantity;
      const isIn    = m.type === 'in' || m.type === 'adjustment';
      const entrada = isIn ? qty : 0;
      const salida  = isIn ? 0  : qty;
      saldo += entrada - salida;
      return { movement: m, entrada, salida, saldo };
    });
  });

  totalEntradas = computed(() => this.rows().reduce((s, r) => s + r.entrada, 0));
  totalSalidas  = computed(() => this.rows().reduce((s, r) => s + r.salida,  0));

  ngOnInit(): void {
    forkJoin({
      products:   this.prodService.getActive(),
      warehouses: this.whService.getActive(),
    }).subscribe(({ products, warehouses }) => {
      this.products.set(products);
      this.warehouses.set(warehouses);
    });
  }

  consultar(): void {
    if (!this.selectedProduct()) return;
    this.loading.set(true);
    this.queried.set(false);
    this.invService.getAllMovements().subscribe(list => {
      this.allMovements.set(list);
      this.loading.set(false);
      this.queried.set(true);
    });
  }

  getProductName(id: number): string {
    return this.products().find(p => p.id === id)?.name ?? `Producto #${id}`;
  }

  getWarehouseName(id: number): string {
    return this.warehouses().find(w => w.id === id)?.name ?? `Bodega #${id}`;
  }

  typeBadge(type: string): { label: string; cls: string } {
    const map: Record<string, { label: string; cls: string }> = {
      in:         { label: 'Entrada',       cls: 'badge--in'         },
      out:        { label: 'Salida',        cls: 'badge--out'        },
      adjustment: { label: 'Ajuste',        cls: 'badge--adjustment' },
      transfer:   { label: 'Transferencia', cls: 'badge--transfer'   },
    };
    return map[type] ?? { label: type, cls: '' };
  }

  formatCurrency(val: string | number): string {
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val || 0);
  }
}
