import { mergeApplicationConfig, ApplicationConfig } from '@angular/core';
import { provideServerRendering } from '@angular/platform-server';
import { HttpBackend, provideHttpClient, withFetch } from '@angular/common/http';
import { appConfig } from './app.config';
import { ServerDataBackend } from './core/data/server-data.backend';

const serverConfig: ApplicationConfig = {
  providers: [provideServerRendering(), provideHttpClient(withFetch()), { provide: HttpBackend, useClass: ServerDataBackend }],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
