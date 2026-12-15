import { Injectable, inject, signal, computed, effect } from '@angular/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { THEME_STORAGE_REPOSITORY_TOKEN, Theme } from '../../domain/theme/repositories/theme-storage.repository';
export type { Theme };

/*
 * El ingreso y la carga inicial son oscuros aunque la app esté en claro. Mientras estén a la vista la barra de estado
 * va oscura; si no, sus iconos salen oscuros sobre fondo oscuro. Se cuenta porque al pasar de una a otra se solapan.
 */
const pantallasDeMarca = signal(0);

export function pantallaDeMarcaVisible(visible: boolean): void {
  pantallasDeMarca.update(n => Math.max(0, n + (visible ? 1 : -1)));
}

@Injectable({ providedIn: 'root' })
export class ThemeFacade {
  private themeStorage = inject(THEME_STORAGE_REPOSITORY_TOKEN);

  private themeSignal = signal<Theme>('dark');

  readonly theme  = this.themeSignal.asReadonly();
  readonly isDark = computed(() => this.themeSignal() === 'dark');

  constructor() {
    effect(() => {
      const theme = this.themeSignal();
      document.documentElement.classList.toggle('dark', theme === 'dark');
      this.updateStatusBar(pantallasDeMarca() > 0 ? 'dark' : theme).catch(console.error);
    });
  }

  private async updateStatusBar(theme: Theme): Promise<void> {
    try {
      await StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light });
      await StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#291a46' : '#f4f0ff' });
    } catch {
      // StatusBar no disponible en web
    }
  }

  async init(): Promise<void> {
    const stored = await this.themeStorage.load();
    if (stored) this.themeSignal.set(stored);
  }

  async toggle(): Promise<void> {
    const next: Theme = this.themeSignal() === 'light' ? 'dark' : 'light';
    await this.themeStorage.save(next);
    this.themeSignal.set(next);
  }

  async setTheme(theme: Theme): Promise<void> {
    await this.themeStorage.save(theme);
    this.themeSignal.set(theme);
  }
}
