import { createAnimation } from '@ionic/angular/standalone';
import { leerTokensMovimiento } from '../../shared/utils/movimiento.utils';

/*
 * Un solo gesto para todas las hojas (alertas, listas de acciones, menú,
 * calculadora, reporte): el velo se funde y el panel sube entero desde abajo;
 * al salir baja y tarda menos. Solo transform y opacity.
 */

const PANELES = '.alert-wrapper, .action-sheet-wrapper, .modal-wrapper, .loading-wrapper';

function partes(base: HTMLElement): { velo: HTMLElement | null; panel: HTMLElement | null } {
  const raiz: ParentNode = base.shadowRoot ?? base;
  return {
    velo: raiz.querySelector<HTMLElement>('ion-backdrop'),
    panel: raiz.querySelector<HTMLElement>(PANELES),
  };
}

function hoja(base: HTMLElement, entra: boolean, desde: string, fundido: boolean) {
  const { hojaMs, curvaHoja, hojaSaleMs, curvaSalida } = leerTokensMovimiento();
  const { velo, panel } = partes(base);

  const raiz = createAnimation()
    .addElement(base)
    .duration(entra ? hojaMs : hojaSaleMs)
    .easing(entra ? curvaHoja : curvaSalida);

  const animaciones = [];

  if (velo) {
    const opacidad = 'var(--backdrop-opacity)';
    animaciones.push(
      createAnimation().addElement(velo).fromTo('opacity', entra ? 0.01 : opacidad, entra ? opacidad : 0),
    );
  }

  if (panel) {
    const quieto = 'translateY(0px)';
    const fuera = `translateY(${desde})`;
    const movimiento = createAnimation()
      .addElement(panel)
      .fromTo('transform', entra ? fuera : quieto, entra ? quieto : fuera);
    /* Los paneles de Ionic nacen invisibles: la opacidad tiene que quedar puesta. */
    if (fundido) movimiento.fromTo('opacity', entra ? 0.01 : 1, entra ? 1 : 0);
    else movimiento.fromTo('opacity', 1, 1);
    animaciones.push(movimiento);
  }

  return raiz.addAnimation(animaciones);
}

export function hojaEntra(base: HTMLElement) {
  return hoja(base, true, leerTokensMovimiento().desplazamientoHoja, false);
}

export function hojaSale(base: HTMLElement) {
  return hoja(base, false, leerTokensMovimiento().desplazamientoHoja, false);
}

/* El panel de arriba (buscador) baja un poco mientras aparece. */
export function panelEntra(base: HTMLElement) {
  return hoja(base, true, `-${leerTokensMovimiento().desplazamientoPx}px`, true);
}

export function panelSale(base: HTMLElement) {
  return hoja(base, false, `-${leerTokensMovimiento().desplazamientoPx}px`, true);
}

/* La capa de espera solo se funde. */
export function capaEntra(base: HTMLElement) {
  return hoja(base, true, '0px', true);
}

export function capaSale(base: HTMLElement) {
  return hoja(base, false, '0px', true);
}

export const ANIMACIONES_DE_HOJA = {
  alertEnter: hojaEntra,
  alertLeave: hojaSale,
  actionSheetEnter: hojaEntra,
  actionSheetLeave: hojaSale,
  loadingEnter: capaEntra,
  loadingLeave: capaSale,
};
