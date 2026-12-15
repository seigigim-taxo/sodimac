import { createAnimation } from '@ionic/angular/standalone';
import { leerTokensMovimiento } from '../../shared/utils/movimiento.utils';

/*
 * Cambio de pantalla, igual que en la app del analista. Sustituye a las de
 * Ionic (más largas y con 40 px de recorrido) por un fundido con un
 * desplazamiento corto, leído de los tokens: «reducir movimiento» lo cubre
 * sin una rama aparte.
 *
 * Ionic apila la página que entra por encima al avanzar y la que sale por
 * encima al volver; por eso al avanzar solo se anima la que entra y al volver
 * solo la que sale, y nunca se ve el fondo vacío entre ambas.
 */

interface OpcionesNavegacion {
  direction?: string;
  enteringEl: HTMLElement;
  leavingEl?: HTMLElement;
}

/* La página real dentro del contenedor del router (mismo criterio que Ionic). */
function paginaIonic(el: HTMLElement): HTMLElement {
  return (el.querySelector(':scope > .ion-page, :scope > ion-nav, :scope > ion-tabs') as HTMLElement | null) ?? el;
}

export function animacionNavegacion(_base: HTMLElement, opciones: OpcionesNavegacion) {
  const { duracionMs, curva, duracionSalidaMs, curvaSalida, desplazamientoPx } = leerTokensMovimiento();
  const atras = opciones.direction === 'back';

  const raiz = createAnimation()
    .addElement(paginaIonic(opciones.enteringEl))
    .fill('both')
    .beforeRemoveClass('ion-page-invisible')
    .duration(atras ? duracionSalidaMs : duracionMs)
    .easing(curva);

  if (!atras) {
    raiz
      .fromTo('opacity', 0.01, 1)
      .fromTo('transform', `translateX(${desplazamientoPx}px)`, 'translateX(0px)');
  }

  if (atras && opciones.leavingEl) {
    const saliente = createAnimation()
      .addElement(paginaIonic(opciones.leavingEl))
      .fill('both')
      .easing(curvaSalida)
      .fromTo('opacity', 1, 0)
      .fromTo('transform', 'translateX(0px)', `translateX(${desplazamientoPx}px)`)
      .onFinish((paso) => {
        if (paso === 1) paginaIonic(opciones.leavingEl as HTMLElement).style.setProperty('display', 'none');
      });
    raiz.addAnimation(saliente);
  }

  return raiz;
}
