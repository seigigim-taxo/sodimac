import { Component, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';

/*
 * Card con un botón de cabecera (ícono + label + chevron) que
 * expande/colapsa contenido — el dueño del estado es quien la usa, acá
 * solo vive la estructura y el ícono que cambia según `visible`.
 *
 * Extraído porque la misma estructura apareció dos veces en
 * CountingPageComponent (Resumen de avance / referencia de un TAG
 * sincronizado), copiada tal cual entre una y otra.
 */
@Component({
  selector: 'app-card-colapsable',
  standalone: true,
  imports: [IonIcon],
  templateUrl: './card-colapsable.component.html',
  // El host es un custom element: sin esto queda `display: inline` por
  // defecto, distinto al <div class="card"> que reemplaza.
  styles: `
    :host { display: block; }

    .card { padding-block: 4px; }

    .cabecera {
      display: flex;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-height: 48px;
      padding: 0;
      border: 0;
      background: none;
      color: var(--app-text);
      font-size: 14px;
      font-weight: 700;
      text-align: start;
      cursor: pointer;
    }

    ion-icon { flex: none; font-size: 20px; }

    .rotulo { flex: 1; min-width: 0; }

    .dato {
      flex: none;
      font-size: 12px;
      font-weight: 600;
      color: var(--app-text-secondary);
    }

    .flecha { color: var(--app-text-muted); }

    .cuerpo {
      padding: 12px 0 10px;
      border-top: 1px solid var(--app-border);
    }
  `,
})
export class CardColapsableComponent {
  icon      = input.required<string>();
  label     = input.required<string>();
  visible   = input.required<boolean>();
  // Resumen de una línea que se lee sin expandir.
  dato      = input<string | null>(null);
  // La card de "Resumen de avance" usa var(--app-primary) para su ícono; el resto, el muted por defecto.
  iconColor = input('var(--app-text-muted)');

  // No se llama "toggle": colisiona con el evento DOM nativo del mismo nombre.
  alternar = output<void>();
}
