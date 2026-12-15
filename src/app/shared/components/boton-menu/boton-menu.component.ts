import { Component, inject } from '@angular/core';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { menuOutline } from 'ionicons/icons';
import { MenuService } from '../../services/menu.service';

@Component({
  selector: 'app-boton-menu',
  standalone: true,
  imports: [IonIcon],
  template: `
    <button type="button" class="icono-btn presionable" aria-label="Abrir el menú" (click)="menu.abrir()">
      <ion-icon name="menu-outline"></ion-icon>
    </button>
  `,
})
export class BotonMenuComponent {
  readonly menu = inject(MenuService);

  constructor() {
    addIcons({ menuOutline });
  }
}
