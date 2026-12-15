import { Injectable, signal } from '@angular/core';

/*
 * Abre y cierra el menú, que es una hoja inferior y vive una sola vez en
 * AppComponent. El botón está en la barra de cada pantalla.
 */
@Injectable({ providedIn: 'root' })
export class MenuService {
  private abiertoSignal = signal(false);
  readonly abierto = this.abiertoSignal.asReadonly();

  abrir(): void {
    this.abiertoSignal.set(true);
  }

  cerrar(): void {
    this.abiertoSignal.set(false);
  }
}
