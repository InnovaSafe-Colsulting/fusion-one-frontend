import { Component, inject, signal, OnInit, AfterViewInit, OnDestroy, ElementRef, ViewChild } from '@angular/core';
import { EmployeesService, Employee, EmployeePerformance } from '../../services/employees.service';
import * as echarts from 'echarts';

@Component({
  selector: 'app-performance-tab',
  standalone: true,
  imports: [],
  templateUrl: './performance-tab.component.html',
  styleUrl: './performance-tab.component.scss',
})
export class PerformanceTabComponent implements OnInit, OnDestroy {
  private empSvc = inject(EmployeesService);

  employees   = signal<Employee[]>([]);
  selected    = signal<Employee | null>(null);
  perf        = signal<EmployeePerformance | null>(null);
  loadingList = signal(true);
  loadingPerf = signal(false);

  @ViewChild('chartOrders')   chartOrdersEl!:   ElementRef;
  @ViewChild('chartSales')    chartSalesEl!:    ElementRef;
  @ViewChild('chartPunctual') chartPunctualEl!: ElementRef;

  private charts: echarts.ECharts[] = [];

  ngOnInit(): void {
    this.empSvc.getAll().subscribe({
      next: list => {
        this.employees.set(list);
        this.loadingList.set(false);
        if (list.length) this.selectEmployee(list[0]);
      },
      error: () => this.loadingList.set(false),
    });
  }

  selectEmployee(emp: Employee): void {
    this.selected.set(emp);
    this.perf.set(null);
    this.loadingPerf.set(true);
    this.empSvc.getPerformance(emp.id).subscribe({
      next: data => { this.perf.set(data); this.loadingPerf.set(false); setTimeout(() => this.renderCharts(), 50); },
      error: ()   => this.loadingPerf.set(false),
    });
  }

  renderCharts(): void {
    this.charts.forEach(c => c.dispose());
    this.charts = [];
    const data = this.perf();
    if (!data) return;

    if (this.chartOrdersEl) {
      const c = echarts.init(this.chartOrdersEl.nativeElement, 'dark');
      c.setOption({
        backgroundColor: 'transparent',
        tooltip: {},
        xAxis: { type: 'category', data: ['Órdenes'], axisLabel: { color: '#aaa' } },
        yAxis: { type: 'value', axisLabel: { color: '#aaa' } },
        series: [{ type: 'bar', data: [data.orders_attended], itemStyle: { color: '#facc15', borderRadius: [6,6,0,0] } }],
      });
      this.charts.push(c);
    }

    if (this.chartSalesEl) {
      const c = echarts.init(this.chartSalesEl.nativeElement, 'dark');
      c.setOption({
        backgroundColor: 'transparent',
        tooltip: { formatter: (p: any) => `$${(+p.value).toLocaleString('es-CO')}` },
        xAxis: { type: 'category', data: ['Ventas', 'Com. pendiente', 'Com. pagada'], axisLabel: { color: '#aaa', fontSize: 10 } },
        yAxis: { type: 'value', axisLabel: { color: '#aaa' } },
        series: [{
          type: 'bar',
          data: [
            { value: +data.total_sales,           itemStyle: { color: '#34d399', borderRadius: [6,6,0,0] } },
            { value: +data.commissions_pending,   itemStyle: { color: '#fb923c', borderRadius: [6,6,0,0] } },
            { value: +data.commissions_paid,      itemStyle: { color: '#60a5fa', borderRadius: [6,6,0,0] } },
          ],
        }],
      });
      this.charts.push(c);
    }

    if (this.chartPunctualEl) {
      const total = (data.commissions_pending ?? 0) + (data.commissions_paid ?? 0);
      const paidPct = total > 0 ? Math.round((+data.commissions_paid / total) * 100) : 0;
      const c = echarts.init(this.chartPunctualEl.nativeElement, 'dark');
      c.setOption({
        backgroundColor: 'transparent',
        tooltip: { formatter: '{b}: {c}%' },
        series: [{
          type: 'pie',
          radius: ['50%', '75%'],
          data: [
            { value: paidPct,       name: 'Pagadas',    itemStyle: { color: '#34d399' } },
            { value: 100 - paidPct, name: 'Pendientes', itemStyle: { color: '#fb923c' } },
          ],
          label: { color: '#aaa' },
        }],
      });
      this.charts.push(c);
    }
  }

  ngOnDestroy(): void { this.charts.forEach(c => c.dispose()); }

  formatCurrency(val: number | string | null | undefined): string {
    if (val == null) return '—';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 0 }).format(+val);
  }
}
