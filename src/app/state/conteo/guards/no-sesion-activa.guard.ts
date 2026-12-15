import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthFacade } from '../../auth/auth.facade';
import { PdaFacade } from '../../pda/pda.facade';
import { ConteoFacade } from '../conteo.facade';
import { RecuperarSesionTrabajoUseCase } from '../../../application/conteo/recuperar-sesion-trabajo.use-case';

/*
 * Bloquea /home (tienda + selección de evento) mientras haya un conteo
 * abierto: reiniciar la selección de evento a mitad de un trabajo activo
 * no tiene sentido de negocio y puede generar sesiones huérfanas. Cubre
 * toda vía de entrada (botón atrás de Android, deep link, navegación
 * manual), no solo el botón de la UI.
 *
 * Se miran DOS fuentes porque una sola no alcanza:
 *  - SQLite: las líneas EN_CURSO, que es lo único que sobrevive a un apagón. Pero
 *    solo cuenta el TAG que la recuperación de sesión retomaría: ver más abajo.
 *  - Memoria: la sesión del ConteoFacade. Las filas no se escriben al abrir el
 *    TAG sino al primer escaneo, así que un TAG recién abierto —o al que le
 *    borraron todas las líneas— no deja rastro en la base y por ahí se colaba
 *    de vuelta a /home, donde el operador podía arrancar otro TAG y abandonar
 *    el primero.
 *
 * La salida de un TAG abierto sin líneas es "Descartar TAG" en la pantalla de
 * conteo: sin eso, esta guarda dejaría al operador encerrado ahí, porque
 * finalizar exige al menos un producto.
 *
 * POR QUÉ LA BASE SE CONSULTA A TRAVÉS DE LA RECUPERACIÓN
 * Antes se miraba "¿hay alguna línea EN_CURSO de este operador y esta PDA?", sin
 * importar de qué día. La recuperación de sesión, que corre al iniciar sesión,
 * descarta a propósito el TAG a medias de un evento que ya pasó (o que quedó
 * cerrado): sin evento elegido, /counting devuelve a /home, y esta guarda volvía
 * a mandar a /counting. Las dos puertas se mandaban de vuelta una a la otra, la
 * navegación nunca terminaba y la pantalla de carga se quedaba en "Todo listo
 * 100 %" sin error ni reporte. Pasó en una PDA de la tienda 4034 (15-dic-2026,
 * 1.0.17) con un TAG de la bodega abierto desde cuatro días antes.
 *
 * Preguntarle a la propia recuperación hace que las dos reglas no puedan volver a
 * discrepar: esta guarda solo cierra el paso cuando hay un TAG que /counting
 * realmente puede mostrar.
 */
export const noSesionActivaGuard: CanActivateFn = async () => {
  const auth       = inject(AuthFacade);
  const pda        = inject(PdaFacade);
  const conteo     = inject(ConteoFacade);
  const recuperar  = inject(RecuperarSesionTrabajoUseCase);
  const router     = inject(Router);

  if (conteo.enCurso()) return router.createUrlTree(['/counting']);

  const operadorId = auth.session()?.operadorId;
  const pdaId      = pda.pdaId();
  if (!operadorId || !pdaId) return true; // sin identidad no puede existir una sesión

  const sesion = await recuperar.execute(operadorId, pdaId);

  return sesion?.conteo ? router.createUrlTree(['/counting']) : true;
};
