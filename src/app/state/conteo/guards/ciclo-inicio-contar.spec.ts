import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanActivateFn, Router, Routes, provideRouter } from '@angular/router';
import { authGuard } from '../../auth/guards/auth.guard';
import { operatorGuard } from '../../auth/guards/operator.guard';
import { noSesionActivaGuard } from './no-sesion-activa.guard';
import { tagEnSesionGuard } from './tag-en-sesion.guard';
import { pdaBloqueadaGuard } from './pda-bloqueada.guard';
import { eventoSeleccionadoGuard } from '../../evento/guards/evento-seleccionado.guard';
import { AuthFacade } from '../../auth/auth.facade';
import { PdaFacade } from '../../pda/pda.facade';
import { ConteoFacade } from '../conteo.facade';
import { ConteoListFacade } from '../conteo-list.facade';
import { ResumenEventoFacade } from '../resumen-evento.facade';
import { EventoFacade } from '../../evento/evento.facade';
import { ZonaFacade } from '../../zona/zona.facade';
import { SucursalFacade } from '../../sucursal/sucursal.facade';
import { ZonificacionFacade } from '../../zonificacion/zonificacion.facade';
import { SesionTrabajoFacade } from '../../sesion-trabajo/sesion-trabajo.facade';
import { CONTEO_REPOSITORY_TOKEN, ConteoRepository } from '../../../domain/conteo/repositories/conteo.repository';
import { EVENTO_REPOSITORY_TOKEN, EventoRepository } from '../../../domain/evento/repositories/evento.repository';
import { EVENTO_SELECCIONADO_STORAGE_TOKEN, EventoSeleccionadoStorageRepository } from '../../../domain/evento/repositories/evento-seleccionado-storage.repository';
import { ZONA_REPOSITORY_TOKEN, ZonaRepository } from '../../../domain/zona/repositories/zona.repository';
import { Evento } from '../../../domain/evento/models/evento.model';
import { Zona } from '../../../domain/zona/models/zona.model';
import { SesionTrabajoEnCurso } from '../../../domain/conteo/models/sesion-trabajo.model';
import { hoySql } from '../../../shared/utils/fecha.utils';

/*
 * Protege contra el cuelgue de la pantalla de carga en «Todo listo 100 %» que se vio en
 * una PDA de la tienda 4034 (15-dic-2026, versión 1.0.17).
 *
 * El 100 % lo pinta la propia pantalla de carga al terminar la descarga. Lo que sigue
 * es navegar a /home, y esa navegación pasa por guards. Si dos de ellos se mandan de
 * vuelta el uno al otro, la navegación no termina, la pantalla no cambia, no hay
 * excepción y por eso tampoco hay reporte automático.
 *
 * Las dos reglas que chocaban:
 *  - noSesionActivaGuard (/home) mandaba a /counting si la base local tenía CUALQUIER línea
 *    EN_CURSO de ese operador y esa PDA, sin mirar de qué día era.
 *  - RecuperarSesionTrabajoUseCase, que corre al iniciar sesión, descarta ese TAG a
 *    medias si su evento quedó fuera de la ventana operativa (hoy y la próxima jornada).
 *    Sin evento elegido, eventoSeleccionadoGuard (/counting) devuelve a /home.
 *
 * Solo les pasaba a las PDAs con un TAG empezado y sin terminar de un día anterior. En esa
 * PDA el operador tenía un TAG de la bodega abierto desde el 11 de diciembre.
 *
 * Qué es real y qué es doble: los cinco guards y el caso de uso de recuperación son los
 * de la app; las facades y los repositorios son dobles con el comportamiento que importa
 * para esta cadena (qué devuelven y cómo cambian sus signals).
 *
 * Ahora noSesionActivaGuard le pregunta a la propia recuperación si hay un TAG que retomar,
 * así que las dos reglas no pueden discrepar. Los tests fijan las tres salidas posibles:
 * sin nada a medias, con un TAG vigente (se protege el trabajo) y con uno que la
 * recuperación descarta (entra a Inicio y no hay ciclo).
 */

@Component({ standalone: true, template: '' })
class PantallaVaciaComponent {}

/*
 * Tope de visitas a guards. Un ciclo real no termina nunca y, como los dobles
 * responden al instante, congelaría el navegador de las pruebas en vez de fallar.
 */
const LIMITE_VISITAS = 40;

const ayer = () => {
  const f = new Date();
  f.setDate(f.getDate() - 1);
  return hoySql(f);
};

const EVENTO_DE_AYER: Evento = {
  id: 5, sucursalId: 1, nombre: 'Inventario de ayer',
  fechaProgramada: ayer(), fechaEjecucion: null, estado: 'ABIERTO',
  fechaRegistro: `${ayer()} 08:00:00`,
};

const EVENTO_DE_HOY: Evento = {
  id: 6, sucursalId: 1, nombre: 'Inventario de hoy',
  fechaProgramada: hoySql(), fechaEjecucion: null, estado: 'ABIERTO',
  fechaRegistro: `${hoySql()} 08:00:00`,
};

const ZONA: Zona = {
  id: 3, sucursalId: 1, nombre: 'SALA_VENTAS',
  descripcion: 'Sala de ventas', tagDesde: 1, tagHasta: 999,
};

const TAG_A_MEDIAS: SesionTrabajoEnCurso = {
  eventoId: 5, conteoId: 2, ubicacionId: 11, zonaId: 3,
  tag: '104', ubicacionPrecisa: 'PASILLO 4',
};

const TAG_DE_HOY: SesionTrabajoEnCurso = { ...TAG_A_MEDIAS, eventoId: 6 };

describe('Navegación de la pantalla de carga a Inicio', () => {
  let visitas: string[];
  let conteoRepo: jasmine.SpyObj<ConteoRepository>;
  let eventoRepo: jasmine.SpyObj<EventoRepository>;
  let router: Router;

  const vigilado = (nombre: string, guard: CanActivateFn): CanActivateFn => (ruta, estado) => {
    visitas.push(`${nombre} → ${estado.url}`);
    if (visitas.length > LIMITE_VISITAS) return false;
    return guard(ruta, estado);
  };

  const rutas: Routes = [
    { path: 'sync-loading', component: PantallaVaciaComponent },
    {
      path: 'home', component: PantallaVaciaComponent,
      canActivate: [vigilado('authGuard', authGuard), vigilado('operatorGuard', operatorGuard), vigilado('noSesionActivaGuard', noSesionActivaGuard)],
    },
    {
      path: 'counting-tag', component: PantallaVaciaComponent,
      canActivate: [vigilado('authGuard', authGuard), vigilado('operatorGuard', operatorGuard),
                    vigilado('eventoSeleccionadoGuard', eventoSeleccionadoGuard), vigilado('pdaBloqueadaGuard', pdaBloqueadaGuard)],
    },
    {
      path: 'counting', component: PantallaVaciaComponent,
      canActivate: [vigilado('authGuard', authGuard), vigilado('operatorGuard', operatorGuard),
                    vigilado('eventoSeleccionadoGuard', eventoSeleccionadoGuard), vigilado('tagEnSesionGuard', tagEnSesionGuard),
                    vigilado('pdaBloqueadaGuard', pdaBloqueadaGuard)],
    },
  ];

  beforeEach(() => {
    visitas = [];

    const eventoElegido = signal<Evento | null>(null);
    const eventoFacade = {
      selectedEvent: eventoElegido.asReadonly(),
      restaurarSeleccion: (e: Evento) => eventoElegido.set(e),
      limpiarSeleccion: async () => eventoElegido.set(null),
    };
    const zonaFacade = {
      tagValue: () => '', selectedZone: () => null, ubicacionPrecisa: () => '', ubicacionId: () => null,
      reset: () => undefined, restaurarSesion: () => undefined,
    };
    const reset = () => jasmine.createSpyObj('Facade', ['reset']);

    conteoRepo = jasmine.createSpyObj('ConteoRepository', ['getSesionEnCurso', 'getEventoIdUltimoTrabajo']);
    eventoRepo = jasmine.createSpyObj<EventoRepository>('EventoRepository', ['getById']);
    const zonaRepo = jasmine.createSpyObj<ZonaRepository>('ZonaRepository', ['getBySucursal']);
    const almacen = jasmine.createSpyObj<EventoSeleccionadoStorageRepository>('Almacen', ['obtener']);

    // Sin nada a medias: el caso normal de una PDA sana.
    conteoRepo.getSesionEnCurso.and.resolveTo(null);
    conteoRepo.getEventoIdUltimoTrabajo.and.resolveTo(null);
    eventoRepo.getById.and.resolveTo(EVENTO_DE_AYER);
    zonaRepo.getBySucursal.and.resolveTo([ZONA]);
    almacen.obtener.and.resolveTo(null);

    TestBed.configureTestingModule({
      providers: [
        provideRouter(rutas),
        { provide: CONTEO_REPOSITORY_TOKEN, useValue: conteoRepo },
        { provide: EVENTO_REPOSITORY_TOKEN, useValue: eventoRepo },
        { provide: ZONA_REPOSITORY_TOKEN, useValue: zonaRepo },
        { provide: EVENTO_SELECCIONADO_STORAGE_TOKEN, useValue: almacen },
        {
          provide: AuthFacade,
          useValue: {
            isAuthenticated: () => true, hasKnownProfile: () => true, isOperator: () => true,
            session: () => ({ operadorId: 7 }),
          },
        },
        { provide: PdaFacade, useValue: { pdaId: () => 1 } },
        { provide: ConteoFacade, useValue: { enCurso: () => false, reset: () => undefined } },
        { provide: EventoFacade, useValue: eventoFacade },
        { provide: ZonaFacade, useValue: zonaFacade },
        { provide: ConteoListFacade, useValue: reset() },
        { provide: ResumenEventoFacade, useValue: reset() },
        { provide: SucursalFacade, useValue: reset() },
        { provide: ZonificacionFacade, useValue: reset() },
      ],
    });
    router = TestBed.inject(Router);
  });

  /* Lo que hace la app: ingreso (restaura la sesión), descarga y luego, al llegar a 100 %, navega a /home. */
  async function iniciarSesionYTerminarLaCarga(): Promise<void> {
    await router.navigateByUrl('/sync-loading');
    await TestBed.inject(SesionTrabajoFacade).restaurar(7, 1);
    visitas.length = 0;
    await router.navigateByUrl('/home');
  }

  it('una PDA sin TAG a medias llega a Inicio sin rebotes', async () => {
    await iniciarSesionYTerminarLaCarga();

    expect(router.url).toBe('/home');
    expect(visitas.length).toBeLessThan(10);
  });

  it('un TAG a medias de un día anterior no impide llegar a Inicio: no hay ciclo', async () => {
    conteoRepo.getSesionEnCurso.and.resolveTo(TAG_A_MEDIAS);

    await iniciarSesionYTerminarLaCarga();

    expect(router.url).toBe('/home');
    expect(visitas.length).toBeLessThan(10);
  });

  it('un TAG a medias de hoy sigue cerrando el paso a Inicio: el trabajo vigente se protege', async () => {
    conteoRepo.getSesionEnCurso.and.resolveTo(TAG_DE_HOY);
    eventoRepo.getById.and.resolveTo(EVENTO_DE_HOY);

    await iniciarSesionYTerminarLaCarga();

    expect(router.url).not.toBe('/home');
    expect(visitas.length).toBeLessThan(LIMITE_VISITAS);
    expect(visitas.some((v) => v.startsWith('noSesionActivaGuard'))).toBeTrue();
    expect(visitas.some((v) => v.startsWith('eventoSeleccionadoGuard'))).toBeTrue();
  });

  it('un TAG a medias de un evento ya cerrado tampoco deja al operador dando vueltas', async () => {
    conteoRepo.getSesionEnCurso.and.resolveTo(TAG_DE_HOY);
    eventoRepo.getById.and.resolveTo({ ...EVENTO_DE_HOY, estado: 'CERRADO' });

    await iniciarSesionYTerminarLaCarga();

    expect(router.url).toBe('/home');
    expect(visitas.length).toBeLessThan(10);
  });
});
