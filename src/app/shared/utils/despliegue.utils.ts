import { Signal, linkedSignal } from '@angular/core';

/*
 * ¿La lista a la vista es la primera con filas? Solo esa se despliega en
 * cascada: filtrar o buscar después no vuelve a animar (el operador está
 * escribiendo o escaneando).
 */
export function crearDespliegue<T>(filas: Signal<readonly T[]>): Signal<boolean> {
  return linkedSignal<readonly T[], boolean>({
    source: filas,
    computation: (_filas, antes) => antes === undefined || (antes.value && antes.source.length === 0),
  });
}
