import { Component, inject, input, output } from '@angular/core';
import { IonBackButton, IonIcon, IonToolbar } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { cloudOfflineOutline, searchOutline } from 'ionicons/icons';
import { NetworkService } from '../../services/network.service';
import { BotonMenuComponent } from '../boton-menu/boton-menu.component';

/*
 * La única barra de arriba de la app: título, conexión (texto y forma, no solo
 * color) y contexto. Las acciones propias de una pantalla se proyectan antes
 * de la lupa y del menú.
 */
@Component({
  selector: 'app-barra-superior',
  standalone: true,
  imports: [IonToolbar, IonBackButton, IonIcon, BotonMenuComponent],
  templateUrl: './barra-superior.component.html',
  styleUrl: './barra-superior.component.scss',
})
export class BarraSuperiorComponent {
  titulo = input.required<string>();
  contexto = input<string | null>(null);
  /* Título más grande (el número de TAG). */
  grande = input(false);
  /* Destino del botón volver; sin valor no hay botón. */
  volver = input<string | null>(null);
  conBuscador = input(false);
  conMenu = input(false);
  buscar = output<void>();

  enLinea = inject(NetworkService).isOnline;

  constructor() {
    addIcons({ cloudOfflineOutline, searchOutline });
  }
}
