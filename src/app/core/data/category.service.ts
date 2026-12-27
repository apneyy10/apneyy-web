import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CATEGORIES, CATEGORY_GROUPS, CategoryGroupId, CategoryOption } from '../constants/listing-options.constant';
import { CatalogItem } from '../models/directory.model';
import { IMAGES } from '../constants/image-manifest';
import { isIconName } from '../../shared/icons';

export interface CategoryGroup {
  id: CategoryGroupId;
  label: string;
  icon: string;
  categories: CategoryOption[];
}

/** Order for places that show every kind of business side by side, so no single kind leads. */
const MIXED_ORDER: readonly CategoryGroupId[] = ['beauty', 'shopping', 'food', 'services', 'community', 'events'];

const GROUP_IDS = CATEGORY_GROUPS.map(g => g.id) as string[];

/**
 * Categories = the built-in list, with the admin-managed catalog (categories/catalog,
 * snapshotted at build time into /data/catalog.json) merged over it.
 */
@Injectable({ providedIn: 'root' })
export class CategoryService {
  private readonly http = inject(HttpClient);
  private readonly catalog = signal<CatalogItem[] | null>(null);

  readonly all = computed<CategoryOption[]>(() => {
    const byId = new Map<string, CategoryOption>(CATEGORIES.map(c => [c.id, { ...c }]));
    for (const item of this.catalog() ?? []) {
      if (!item?.id) continue;
      if (item.active === false) {
        byId.delete(item.id);
        continue;
      }
      const base = byId.get(item.id);
      byId.set(item.id, {
        id: item.id,
        label: item.label || base?.label || item.id,
        // Older catalog entries hold an emoji here; only icon names from the bundled set are used.
        icon: isIconName(item.icon) ? item.icon : base?.icon || 'store',
        group: (GROUP_IDS.includes(item.group) ? item.group : base?.group || 'services') as CategoryGroupId,
        suggestedTags: item.suggestedTags ?? base?.suggestedTags ?? [],
        requiresLicense: item.requiresLicense ?? base?.requiresLicense,
      });
    }
    return [...byId.values()];
  });

  readonly groups = computed<CategoryGroup[]>(() =>
    CATEGORY_GROUPS.map(g => ({ ...g, categories: this.all().filter(c => c.group === g.id) }))
  );

  readonly mixedGroups = computed<CategoryGroup[]>(() =>
    [...this.groups()].sort((a, b) => MIXED_ORDER.indexOf(a.id) - MIXED_ORDER.indexOf(b.id))
  );

  /**
   * All categories, taking one from each group in turn (biggest first within a group), so the
   * largest group doesn't fill the front. The catch-all and categories without listings come last.
   */
  mixed(counts: Record<string, number>): CategoryOption[] {
    const last = (c: CategoryOption) => (counts[c.id] ? (c.id === 'other_service' ? 1 : 0) : 2);
    const lists = this.mixedGroups().map(g =>
      [...g.categories].sort((a, b) => last(a) - last(b) || (counts[b.id] || 0) - (counts[a.id] || 0))
    );
    const turns = Math.max(0, ...lists.map(l => l.length));
    const out = Array.from({ length: turns }, (_, i) => lists.flatMap(l => l[i] ?? [])).flat();
    return out.sort((a, b) => last(a) - last(b));
  }

  load(): Promise<void> {
    return firstValueFrom(this.http.get<{ items: CatalogItem[] | null }>('/data/catalog.json'))
      .then(r => this.catalog.set(Array.isArray(r?.items) ? r.items : null))
      .catch(() => undefined);
  }

  get(id: string): CategoryOption | undefined {
    return this.all().find(c => c.id === id) ?? CATEGORIES.find(c => c.id === id);
  }

  label(id: string): string {
    return this.get(id)?.label ?? id.replace(/_/g, ' ');
  }

  /** Lucide icon name for the category. */
  icon(id: string): string {
    return this.get(id)?.icon ?? 'store';
  }

  /** Photo key for the category, falling back to its group's photo. */
  image(id: string): string | null {
    if (`cat/${id}` in IMAGES) return `cat/${id}`;
    const group = `group/${this.group(id)}`;
    return group in IMAGES ? group : null;
  }

  /**
   * A sample photo for a listing without its own. Big categories have several (`cat/restaurant`,
   * `cat/restaurant-2`, ...); the listing's id picks one, so lists look varied and each listing keeps its photo.
   */
  sampleImage(id: string, seed: string): string | null {
    let count = 1;
    while (`cat/${id}-${count + 1}` in IMAGES) count++;
    if (count === 1) return this.image(id);
    let hash = 0;
    for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const n = (hash % count) + 1;
    return n === 1 ? `cat/${id}` : `cat/${id}-${n}`;
  }

  group(id: string): CategoryGroupId {
    return this.get(id)?.group ?? 'services';
  }
}
