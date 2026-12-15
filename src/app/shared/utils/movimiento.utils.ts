/*
 * Lectura de los tokens de movimiento (variables.scss) desde TypeScript. Las
 * animaciones que Ionic crea por código (cambio de pantalla y hojas) no pueden
 * usar `var(--motion-*)` dentro de sus fotogramas, así que leen acá la MISMA
 * fuente: el CSS manda y no hay una segunda tabla de duraciones en TS.
 */

export interface TokensMovimiento {
  /* Entrada de pantalla (--motion-slow, --ease-out). */
  duracionMs: number;
  curva: string;
  /* La pantalla que se va al volver: más corta y acelerando. */
  duracionSalidaMs: number;
  curvaSalida: string;
  /* Desplazamiento corto en px; 0 con «reducir movimiento». */
  desplazamientoPx: number;
  /* Hojas: entran con --motion-hoja y salen antes, con --motion-hoja-sale. */
  hojaMs: number;
  curvaHoja: string;
  hojaSaleMs: number;
  /* Cuánto se desplaza una hoja: su altura entera, o 0 con «reducir movimiento». */
  desplazamientoHoja: string;
}

/* Respaldo si los estilos globales no están cargados (pruebas aisladas). */
export const TOKENS_MOVIMIENTO_RESPALDO: TokensMovimiento = {
  duracionMs: 200,
  curva: 'cubic-bezier(0.2, 0, 0, 1)',
  duracionSalidaMs: 160,
  curvaSalida: 'cubic-bezier(0.4, 0, 1, 1)',
  desplazamientoPx: 8,
  hojaMs: 340,
  curvaHoja: 'cubic-bezier(0.32, 0.72, 0, 1)',
  hojaSaleMs: 260,
  desplazamientoHoja: '100%',
};

/* «200ms» → 200, «0.2s» → 200. Texto no reconocible → null. */
export function parsearDuracionMs(texto: string): number | null {
  const m = /^\s*(-?\d*\.?\d+)\s*(ms|s)\s*$/i.exec(texto);
  if (!m) return null;
  const valor = parseFloat(m[1]);
  return m[2].toLowerCase() === 's' ? valor * 1000 : valor;
}

/* «8px» → 8. Texto no reconocible → null. */
export function parsearPx(texto: string): number | null {
  const m = /^\s*(-?\d*\.?\d+)\s*px\s*$/i.exec(texto);
  return m ? parseFloat(m[1]) : null;
}

export function leerTokensMovimiento(raiz: Element = document.documentElement): TokensMovimiento {
  const estilo = getComputedStyle(raiz);
  const texto = (nombre: string): string => estilo.getPropertyValue(nombre).trim();
  const ms = (nombre: string, respaldo: number): number => parsearDuracionMs(texto(nombre)) ?? respaldo;
  const R = TOKENS_MOVIMIENTO_RESPALDO;

  return {
    duracionMs: ms('--motion-slow', R.duracionMs),
    curva: texto('--ease-out') || R.curva,
    duracionSalidaMs: ms('--motion-base', R.duracionSalidaMs),
    curvaSalida: texto('--ease-in') || R.curvaSalida,
    desplazamientoPx: parsearPx(texto('--motion-shift')) ?? R.desplazamientoPx,
    hojaMs: ms('--motion-hoja', R.hojaMs),
    curvaHoja: texto('--ease-hoja') || R.curvaHoja,
    hojaSaleMs: ms('--motion-hoja-sale', R.hojaSaleMs),
    desplazamientoHoja: texto('--motion-shift-hoja') || R.desplazamientoHoja,
  };
}
