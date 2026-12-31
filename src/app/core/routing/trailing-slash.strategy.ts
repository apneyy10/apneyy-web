import { PathLocationStrategy } from '@angular/common';
import { Injectable } from '@angular/core';

/**
 * Ends every link and every address in the address bar with a slash. The host serves pages at /about/ and answers
 * /about with a 301, so a link without it costs one more request. The router itself never sees the slash:
 * Angular's Location takes it off when it reads an address.
 */
@Injectable({ providedIn: 'root' })
export class TrailingSlashStrategy extends PathLocationStrategy {
  override prepareExternalUrl(internal: string): string {
    const url = super.prepareExternalUrl(internal);
    const end = url.search(/[?#]|$/);
    return url[end - 1] === '/' ? url : `${url.slice(0, end)}/${url.slice(end)}`;
  }
}
