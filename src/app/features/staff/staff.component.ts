import { Component, signal, OnInit, inject } from '@angular/core';
import { EmployeesTabComponent } from './tabs/employees-tab/employees-tab.component';
import { RolesTabComponent } from './tabs/roles-tab/roles-tab.component';
import { ShiftsTabComponent } from './tabs/shifts-tab/shifts-tab.component';
import { SchedulesTabComponent } from './tabs/schedules-tab/schedules-tab.component';
import { CommissionsTabComponent } from './tabs/commissions-tab/commissions-tab.component';
import { PerformanceTabComponent } from './tabs/performance-tab/performance-tab.component';
import { EmployeesService, Employee } from './services/employees.service';

type TabId = 'employees' | 'roles' | 'shifts' | 'schedules' | 'commissions' | 'performance';

@Component({
  selector: 'app-staff',
  standalone: true,
  imports: [
    EmployeesTabComponent,
    RolesTabComponent,
    ShiftsTabComponent,
    SchedulesTabComponent,
    CommissionsTabComponent,
    PerformanceTabComponent,
  ],
  templateUrl: './staff.component.html',
  styleUrl: './staff.component.scss',
})
export class StaffComponent implements OnInit {
  private empSvc = inject(EmployeesService);

  activeTab    = signal<TabId>('employees');
  employees    = signal<Employee[]>([]);
  hasSchedules = signal(false);
  showShiftTooltip = signal(false);

  readonly tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'employees',   label: 'Empleados',  icon: '👤' },
    { id: 'roles',       label: 'Roles',      icon: '🏷️' },
    { id: 'shifts',      label: 'Turnos',     icon: '🕐' },
    { id: 'schedules',   label: 'Horarios',   icon: '📅' },
    { id: 'commissions', label: 'Comisiones', icon: '💰' },
    { id: 'performance', label: 'Desempeño',  icon: '📊' },
  ];

  ngOnInit(): void {
    this.empSvc.getAll().subscribe({ next: list => this.employees.set(list) });
  }

  setTab(id: TabId): void {
    if (id === 'shifts' && !this.hasSchedules()) return;
    this.activeTab.set(id);
  }

  onShiftsClick(): void {
    if (!this.hasSchedules()) this.showShiftTooltip.set(true);
  }

  hideShiftTooltip(): void { this.showShiftTooltip.set(false); }
}
