import { Component, signal } from '@angular/core';

@Component({
  selector: 'app-calculator',
  standalone: true,
  imports: [],
  templateUrl: './calculator.component.html',
  styleUrl: './calculator.component.scss',
})
export class CalculatorComponent {
  isOpen     = signal(false);
  display    = signal('0');
  expression = signal('');
  history    = signal<string[]>([]);
  justEvaled = false;

  readonly buttons = [
    ['C', '±', '%', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '−'],
    ['1', '2', '3', '+'],
    ['0', '.', '⌫', '='],
  ];

  press(btn: string): void {
    const cur = this.display();

    if (btn === 'C') {
      this.display.set('0');
      this.expression.set('');
      this.justEvaled = false;
      return;
    }

    if (btn === '⌫') {
      if (this.justEvaled) { this.display.set('0'); this.justEvaled = false; return; }
      this.display.set(cur.length > 1 ? cur.slice(0, -1) : '0');
      return;
    }

    if (btn === '±') {
      this.display.set(cur.startsWith('-') ? cur.slice(1) : '-' + cur);
      return;
    }

    if (btn === '%') {
      const val = parseFloat(cur);
      if (!isNaN(val)) this.display.set(String(val / 100));
      return;
    }

    if (btn === '=') {
      const expr = this.expression() + cur;
      try {
        const normalized = expr.replace(/÷/g, '/').replace(/×/g, '*').replace(/−/g, '-');
        const result     = Function(`'use strict'; return (${normalized})`)();
        const resultStr  = String(parseFloat(result.toFixed(10)));
        this.history.update(h => [`${expr} = ${resultStr}`, ...h].slice(0, 10));
        this.display.set(resultStr);
        this.expression.set('');
        this.justEvaled = true;
      } catch {
        this.display.set('Error');
        this.expression.set('');
        this.justEvaled = true;
      }
      return;
    }

    if (['÷', '×', '−', '+'].includes(btn)) {
      this.expression.set(this.expression() + cur + btn);
      this.display.set('0');
      this.justEvaled = false;
      return;
    }

    if (this.justEvaled) {
      this.display.set(btn === '.' ? '0.' : btn);
      this.justEvaled = false;
      return;
    }

    if (btn === '.' && cur.includes('.')) return;
    this.display.set(cur === '0' && btn !== '.' ? btn : cur + btn);
  }

  isOperator(btn: string): boolean { return ['÷', '×', '−', '+'].includes(btn); }
  isEquals(btn: string):   boolean { return btn === '='; }
  isSpecial(btn: string):  boolean { return ['C', '±', '%', '⌫'].includes(btn); }

  toggle(): void { this.isOpen.update(v => !v); }
  close(): void  { this.isOpen.set(false); }
}
