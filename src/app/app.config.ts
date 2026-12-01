import { registerLocaleData } from '@angular/common';
import localeId from '@angular/common/locales/id';
import {
  ApplicationConfig,
  Injectable,
  LOCALE_ID,
  inject,
  provideZoneChangeDetection,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { provideRouter, RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { routes } from './app.routes';

registerLocaleData(localeId, 'id-ID');

@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const pageTitle = this.buildTitle(snapshot);
    this.title.setTitle(pageTitle ? `${pageTitle} — Arsip Jaminan` : 'Arsip Jaminan');
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideAnimationsAsync(),
    { provide: LOCALE_ID, useValue: 'id-ID' },
    { provide: TitleStrategy, useClass: AppTitleStrategy },
  ],
};
