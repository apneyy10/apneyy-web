import { FetchBackend, HttpBackend, HttpErrorResponse, HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Observable, of, throwError } from 'rxjs';

/** Returns the content of a /data file, or undefined if there is none. */
export type DataReader = (path: string) => unknown;

/** While prerendering: the files build-data.mjs just wrote. */
const fromBuild: DataReader = path => {
  for (const root of [join(process.cwd(), 'public'), join(process.cwd(), 'dist', 'apneyy-web', 'browser')]) {
    const file = join(root, path);
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  }
  return undefined;
};

/** Where /data files come from when server.ts makes a page; without it, the build's files are used. */
export const DATA_READER = new InjectionToken<DataReader>('DATA_READER');

/**
 * Server only. While a page is rendered there is no web server to fetch /data/*.json from, so read the files
 * directly. A backend and not an interceptor, because an interceptor would answer before Angular's
 * transfer cache sees the data, and the browser would fetch it all again.
 */
@Injectable()
export class ServerDataBackend implements HttpBackend {
  private readonly network = inject(FetchBackend);
  private readonly read = inject(DATA_READER, { optional: true }) ?? fromBuild;

  handle(req: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    if (!req.url.startsWith('/data/') || req.method !== 'GET') return this.network.handle(req);
    const path = decodeURIComponent(req.url.split('?')[0]);
    if (path.includes('..')) return throwError(() => new Error('bad path'));
    const body = this.read(path);
    return body === undefined ? throwError(() => new HttpErrorResponse({ status: 404, url: req.url })) : of(new HttpResponse({ status: 200, url: req.url, body }));
  }
}
