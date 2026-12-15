import { animacionNavegacion } from './app/core/movimiento/animacion-navegacion';
import { ANIMACIONES_DE_HOJA } from './app/core/movimiento/animacion-hoja';
import { APP_INITIALIZER, ErrorHandler } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { retirarBienvenida } from './app/core/arranque/retirar-bienvenida';
import { provideHttpClient } from '@angular/common/http';
import { RouteReuseStrategy, provideRouter, withPreloading, PreloadAllModules } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular/standalone';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';
import { GlobalErrorHandler } from './app/core/error-report/global-error.handler';
import { ReportSyncService } from './app/core/error-report/report-sync.service';
import { AuthFacade } from './app/state/auth/auth.facade';
import { ThemeFacade } from './app/state/theme/theme.facade';
import { AjustesFacade } from './app/state/ajustes/ajustes.facade';
import { PdaFacade } from './app/state/pda/pda.facade';
import { SesionTrabajoFacade } from './app/state/sesion-trabajo/sesion-trabajo.facade';
import { SqliteDatabaseRepository } from './app/data/database/database.repository';
import { DATABASE_REPOSITORY_TOKEN, DatabaseRepository } from './app/domain/database/repositories/database.repository';
import { AUTH_API_REPOSITORY_TOKEN } from './app/domain/auth/repositories/auth-api.repository';
import { SESSION_STORAGE_REPOSITORY_TOKEN } from './app/domain/auth/repositories/session-storage.repository';
import { THEME_STORAGE_REPOSITORY_TOKEN } from './app/domain/theme/repositories/theme-storage.repository';
import { AJUSTES_STORAGE_REPOSITORY_TOKEN } from './app/domain/ajustes/repositories/ajustes-storage.repository';
import { PDA_REPOSITORY_TOKEN } from './app/domain/pda/repositories/pda.repository';
import { EVENTO_REPOSITORY_TOKEN } from './app/domain/evento/repositories/evento.repository';
import { EVENTO_SELECCIONADO_STORAGE_TOKEN } from './app/domain/evento/repositories/evento-seleccionado-storage.repository';
import { MUESTRA_REPOSITORY_TOKEN } from './app/domain/muestra/repositories/muestra.repository';
import { MUESTRA_DETALLE_REPOSITORY_TOKEN } from './app/domain/muestra/repositories/muestra-detalle.repository';
import { PLAN_MUESTRA_REPOSITORY_TOKEN } from './app/domain/muestra/repositories/plan-muestra.repository';
import { OPERADOR_REPOSITORY_TOKEN } from './app/domain/auth/repositories/operador.repository';
import { SUCURSAL_REPOSITORY_TOKEN } from './app/domain/sucursal/repositories/sucursal.repository';
import { ZONA_REPOSITORY_TOKEN } from './app/domain/zona/repositories/zona.repository';
import { UBICACION_REPOSITORY_TOKEN } from './app/domain/ubicacion/repositories/ubicacion.repository';
import { CONTEO_REPOSITORY_TOKEN } from './app/domain/conteo/repositories/conteo.repository';
import { META_REPOSITORY_TOKEN } from './app/domain/meta/repositories/meta.repository';
import { SqliteMetaRepository } from './app/data/meta/meta.repository';
import { DETECCION_CAPTURA_TOKEN } from './app/domain/conteo/services/deteccion-captura.service';
import { DeteccionCapturaTecladoService } from './app/data/conteo/deteccion-captura-teclado.service';
import { SINCRONIZACION_REPOSITORY_TOKEN } from './app/domain/sincronizacion/repositories/sincronizacion.repository';
import { PREPARACION_API_REPOSITORY_TOKEN } from './app/domain/sincronizacion/repositories/preparacion-api.repository';
import { ESTADO_CARGAS_API_REPOSITORY_TOKEN } from './app/domain/sincronizacion/repositories/estado-cargas-api.repository';
import { RESPALDO_REPOSITORY_TOKEN } from './app/domain/respaldo/repositories/respaldo.repository';
import {
  ACTUALIZACION_API_REPOSITORY_TOKEN,
  DESCARGA_REPOSITORY_TOKEN,
  INSTALADOR_REPOSITORY_TOKEN,
} from './app/domain/actualizacion/repositories/actualizacion.repository';
import { ActualizacionApiService } from './app/data/actualizacion/actualizacion-api.service';
import { CapacitorDescargaService } from './app/data/actualizacion/descarga.service';
import { CapacitorInstaladorService } from './app/data/actualizacion/instalador.service';
import { PreparacionApiService } from './app/data/sincronizacion/preparacion-api.service';
import { EstadoCargasApiService } from './app/data/sincronizacion/estado-cargas-api.service';
import { ZonificacionApiService } from './app/data/zonificacion/zonificacion-api.service';
import { SqliteZonificacionRepository } from './app/data/zonificacion/zonificacion-local.repository';
import { ZONIFICACION_API_REPOSITORY_TOKEN } from './app/domain/zonificacion/repositories/zonificacion-api.repository';
import { ZONIFICACION_LOCAL_REPOSITORY_TOKEN } from './app/domain/zonificacion/repositories/zonificacion-local.repository';
import { FilesystemRespaldoRepository } from './app/data/respaldo/respaldo.repository';
import { CapacitorThemeStorageRepository } from './app/data/theme/theme-storage.repository';
import { CapacitorAjustesStorageRepository } from './app/data/ajustes/ajustes-storage.repository';
import { CapacitorPdaRepository } from './app/data/pda/pda.repository';
import { SqliteConteoRepository } from './app/data/conteo/conteo.repository';
import { SqliteSincronizacionRepository } from './app/data/sincronizacion/sincronizacion.repository';
import { SqliteZonaRepository } from './app/data/zona/zona.repository';
import { SqliteUbicacionRepository } from './app/data/ubicacion/ubicacion.repository';
import { SqliteEventoRepository } from './app/data/evento/evento.repository';
import { CapacitorEventoSeleccionadoStorageRepository } from './app/data/evento/evento-seleccionado-storage.repository';
import { SqliteMuestraRepository } from './app/data/muestra/muestra.repository';
import { SqliteMuestraDetalleRepository } from './app/data/muestra/muestra-detalle.repository';
import { SqlitePlanMuestraRepository } from './app/data/muestra/sqlite-plan-muestra.repository';
import { AuthService } from './app/data/auth/auth.service';
import { CapacitorSessionStorageRepository } from './app/data/auth/session-storage.repository';
import { SqliteOperadorRepository } from './app/data/auth/operador.repository';
import { SqliteSucursalRepository } from './app/data/sucursal/sucursal.repository';
import { VALIDACION_REPOSITORY_TOKEN } from './app/domain/validacion/repositories/validacion.repository';
import { SqliteValidacionRepository } from './app/data/validacion/validacion.repository';
import { PRE_VARIANCE_REPOSITORY_TOKEN } from './app/domain/pre-variance/repositories/pre-variance.repository';
import { SqlitePreVarianceRepository } from './app/data/pre-variance/pre-variance.repository';
import { RECUENTO_REPOSITORY_TOKEN } from './app/domain/recuento/repositories/recuento.repository';
import { SqliteRecuentoRepository } from './app/data/recuento/recuento.repository';

/*
 * DB must complete before Auth or PDA query SQLite.
 * Theme uses Capacitor Preferences (not SQLite) — runs in parallel.
 *
 * El try/catch es deliberado: un APP_INITIALIZER que rechaza aborta el bootstrap
 * y deja la pantalla EN BLANCO, sin ninguna pista de qué falló. Prefiere arrancar
 * y que el error se vea al intentar usar la app (login, conteo), que es donde el
 * operador puede reportarlo. El detalle queda en consola con este tag.
 */
const initializeApp = (
  db:   DatabaseRepository,
  auth: AuthFacade,
  pda:  PdaFacade,
  sesionTrabajo: SesionTrabajoFacade,
) => async () => {
  try {
    await db.initialize();
    await Promise.all([auth.init(), pda.init()]);

    /*
     * La restauración va acá, antes de que el router evalúe el primer guard: si
     * corriera después, noSesionActivaGuard ya habría visto el conteo EN_CURSO
     * en la base sin el evento ni el TAG en memoria, que es exactamente el
     * estado que produce el ciclo de redirecciones.
     */
    const operadorId = auth.session()?.operadorId;
    const pdaId      = pda.pdaId();
    if (operadorId && pdaId) {
      await sesionTrabajo.restaurar(operadorId, pdaId);
    }
  } catch (err) {
    console.error('[initializeApp] fallo al inicializar la app:', err);
  }
};

const initializeTheme = (theme: ThemeFacade) => () => theme.init();

/*
 * Los ajustes usan Preferences, no SQLite: van por su cuenta y no esperan a la
 * base. Tienen que estar cargados antes del primer TAG finalizado.
 */
const initializeAjustes = (ajustes: AjustesFacade) => () => ajustes.init();

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular({ navAnimation: animacionNavegacion, ...ANIMACIONES_DE_HOJA }),
    provideRouter(routes, withPreloading(PreloadAllModules)),
    provideHttpClient(),
    { provide: DATABASE_REPOSITORY_TOKEN, useClass: SqliteDatabaseRepository },
    { provide: PDA_REPOSITORY_TOKEN,      useClass: CapacitorPdaRepository },
    {
      provide:    APP_INITIALIZER,
      useFactory: initializeApp,
      deps:       [DATABASE_REPOSITORY_TOKEN, AuthFacade, PdaFacade, SesionTrabajoFacade],
      multi:      true,
    },
    {
      provide:    APP_INITIALIZER,
      useFactory: initializeTheme,
      deps:       [ThemeFacade],
      multi:      true,
    },
    {
      provide:    APP_INITIALIZER,
      useFactory: initializeAjustes,
      deps:       [AjustesFacade],
      multi:      true,
    },
    { provide: AUTH_API_REPOSITORY_TOKEN,        useClass: AuthService },
    { provide: SESSION_STORAGE_REPOSITORY_TOKEN, useClass: CapacitorSessionStorageRepository },
    { provide: THEME_STORAGE_REPOSITORY_TOKEN,   useClass: CapacitorThemeStorageRepository },
    { provide: AJUSTES_STORAGE_REPOSITORY_TOKEN, useClass: CapacitorAjustesStorageRepository },
    { provide: OPERADOR_REPOSITORY_TOKEN,        useClass: SqliteOperadorRepository },
    { provide: SUCURSAL_REPOSITORY_TOKEN,        useClass: SqliteSucursalRepository },
    { provide: EVENTO_REPOSITORY_TOKEN,          useClass: SqliteEventoRepository },
    { provide: EVENTO_SELECCIONADO_STORAGE_TOKEN, useClass: CapacitorEventoSeleccionadoStorageRepository },
    { provide: MUESTRA_REPOSITORY_TOKEN,         useClass: SqliteMuestraRepository },
    { provide: MUESTRA_DETALLE_REPOSITORY_TOKEN, useClass: SqliteMuestraDetalleRepository },
    { provide: META_REPOSITORY_TOKEN,            useClass: SqliteMetaRepository },

    // Muestra de reconteo: genera muestra acotada a partir de SKUs contados en iteración anterior.
    { provide: PLAN_MUESTRA_REPOSITORY_TOKEN,     useClass: SqlitePlanMuestraRepository },
    { provide: ZONA_REPOSITORY_TOKEN,            useClass: SqliteZonaRepository },
    { provide: UBICACION_REPOSITORY_TOKEN,       useClass: SqliteUbicacionRepository },
    { provide: CONTEO_REPOSITORY_TOKEN,          useClass: SqliteConteoRepository },
    /*
     * Cómo se decide si un código vino de la pistola o del teclado. Hoy es una
     * estimación por el ritmo de tecleo, porque el lector de las Meferi entrega
     * como teclado. Si algún día se lo puede poner en modo intent, se cambia
     * acá y no en la pantalla de conteo.
     */
    { provide: DETECCION_CAPTURA_TOKEN,          useClass: DeteccionCapturaTecladoService },
    { provide: SINCRONIZACION_REPOSITORY_TOKEN,  useClass: SqliteSincronizacionRepository },
    { provide: PREPARACION_API_REPOSITORY_TOKEN, useClass: PreparacionApiService },
    { provide: ESTADO_CARGAS_API_REPOSITORY_TOKEN, useClass: EstadoCargasApiService },
    { provide: ZONIFICACION_API_REPOSITORY_TOKEN,   useClass: ZonificacionApiService },
    { provide: ZONIFICACION_LOCAL_REPOSITORY_TOKEN, useClass: SqliteZonificacionRepository },
    { provide: RESPALDO_REPOSITORY_TOKEN,        useClass: FilesystemRespaldoRepository },

    /*
     * Autoactualización. Las tres piezas van separadas porque tienen
     * naturalezas distintas —una consulta HTTP, una descarga nativa y el
     * instalador del sistema—, y así la lógica de cuándo actualizar se puede
     * probar sin nada de Android de por medio.
     */
    { provide: ACTUALIZACION_API_REPOSITORY_TOKEN, useClass: ActualizacionApiService },
    { provide: DESCARGA_REPOSITORY_TOKEN,          useClass: CapacitorDescargaService },
    { provide: INSTALADOR_REPOSITORY_TOKEN,        useClass: CapacitorInstaladorService },
    { provide: VALIDACION_REPOSITORY_TOKEN,     useClass: SqliteValidacionRepository },
    { provide: PRE_VARIANCE_REPOSITORY_TOKEN,  useClass: SqlitePreVarianceRepository },
    { provide: RECUENTO_REPOSITORY_TOKEN,      useClass: SqliteRecuentoRepository },
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
}).then((ref) => {
  const sync = ref.injector.get(ReportSyncService);
  sync.init();
})
  .catch((err) => console.error('[bootstrap] la app no pudo arrancar:', err))
  /* Haya arrancado o no, la bienvenida se retira: no puede quedar tapando la pantalla. */
  .finally(() => void retirarBienvenida());
