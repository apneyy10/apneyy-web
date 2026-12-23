import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo/seo.service';
import { environment } from '../../../environments/environment';
import { LEGAL_DOCS, LegalKind, legalDoc, parseLegal } from './legal-content';

/** Terms, Privacy Policy and the other legal pages; which one comes from the route's data.kind. */
@Component({
  selector: 'app-legal',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="apneyy-container grid gap-10 py-14 lg:grid-cols-[15rem_1fr]">
      <nav aria-label="Legal pages" class="lg:sticky lg:top-24 lg:self-start">
        <h2 class="text-xs font-bold uppercase tracking-[.14em] text-ink-3">Legal</h2>
        <ul class="mt-3 flex flex-wrap gap-2 lg:flex-col lg:gap-1">
          @for (d of docs; track d.kind) {
            <li>
              <a [routerLink]="d.path" class="block rounded-lg px-3 py-1.5 text-sm transition"
                [class]="d.kind === doc.kind ? 'bg-brand-light font-semibold text-brand-ink' : 'text-ink-2 hover:bg-sunk hover:text-ink'"
                [attr.aria-current]="d.kind === doc.kind ? 'page' : null">{{ d.title }}</a>
            </li>
          }
        </ul>
      </nav>
      <article class="max-w-3xl">
        <h1 class="font-display text-3xl font-bold tracking-tight sm:text-4xl">{{ doc.title }}</h1>
        @if (doc.updated) { <p class="mt-2 text-sm text-ink-3">Last Updated: {{ doc.updated }}</p> }
        <div class="mt-8 space-y-4 leading-relaxed text-ink-2">
          @for (b of blocks; track $index) {
            @switch (b.type) {
              @case ('h') { <h2 class="!mt-9 font-display text-xl font-bold text-ink">{{ b.text }}</h2> }
              @case ('note') { <p class="rounded-xl border border-brand/30 bg-brand-light px-4 py-3 font-semibold text-brand-ink">{{ b.text }}</p> }
              @case ('ul') {
                <ul class="list-disc space-y-1.5 pl-6 marker:text-ink-4">
                  @for (i of b.items; track $index) { <li>{{ i }}</li> }
                </ul>
              }
              @default { <p>@if (b.lead) {<strong class="font-semibold text-ink">{{ b.lead }}</strong>}{{ b.text }}@if (b.url) {<a [href]="b.url" target="_blank" rel="noopener" class="break-words text-brand underline">{{ b.url }}</a>}</p> }
            }
          }
        </div>
        @if (doc.updated) {
          <p class="mt-10 rounded-2xl bg-sunk px-5 py-4 text-sm text-ink-2">
            Questions, corrections or requests: email <a [href]="'mailto:' + email" class="font-semibold text-brand underline">{{ email }}</a>.
          </p>
        }
      </article>
    </div>
  `,
})
export class LegalComponent {
  readonly doc = legalDoc(inject(ActivatedRoute).snapshot.data['kind'] as LegalKind);
  readonly docs = LEGAL_DOCS;
  readonly blocks = parseLegal(this.doc.body);
  readonly email = environment.supportEmail;

  constructor() {
    inject(SeoService).set({ title: this.doc.title, description: this.doc.description, path: this.doc.path });
  }
}
