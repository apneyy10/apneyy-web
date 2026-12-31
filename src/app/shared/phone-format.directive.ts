import { Directive, ElementRef, inject } from '@angular/core';
import { caretAfterDigits, formatPhoneNumber } from '../core/util/phone.util';

/** Formats a US or Canadian number while it is typed: 7325550187 becomes (732) 555-0187. Goes on a form's phone input. */
@Directive({ selector: 'input[appPhoneFormat]', standalone: true })
export class PhoneFormatDirective {
  constructor() {
    const el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    // Capture runs before Angular's own listener, so the form gets the formatted number.
    el.addEventListener('input', () => this.format(el), { capture: true });
  }

  private format(el: HTMLInputElement): void {
    const typed = el.value;
    const formatted = formatPhoneNumber(typed);
    if (formatted === typed) return;
    const digits = (s: string) => s.replace(/\D/g, '').length;
    const before = digits(typed.slice(0, el.selectionStart ?? typed.length));
    el.value = formatted;
    const caret = caretAfterDigits(formatted, before - (digits(typed) - digits(formatted)));
    el.setSelectionRange(caret, caret);
  }
}
