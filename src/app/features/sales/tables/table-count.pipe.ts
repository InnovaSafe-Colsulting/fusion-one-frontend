import { Pipe, PipeTransform } from '@angular/core';
import { RestaurantTable, TableStatus } from './tables.service';

@Pipe({ name: 'tableCount', standalone: true })
export class TableCountPipe implements PipeTransform {
  transform(tables: RestaurantTable[], status: TableStatus): number {
    return tables.filter(t => t.status === status).length;
  }
}
