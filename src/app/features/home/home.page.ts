import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ViewWillEnter } from '@ionic/angular';
import {
  IonButton,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonSpinner,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { alertCircleOutline, arrowForwardOutline, businessOutline, calendarOutline, checkmarkCircle, chevronDownOutline, chevronForwardOutline, ellipseOutline, informationCircleOutline, layersOutline, syncOutline } from 'ionicons/icons';
import { AuthFacade } from '../../state/auth/auth.facade';
import { PdaFacade } from '../../state/pda/pda.facade';
import { SucursalFacade } from '../../state/sucursal/sucursal.facade';
import { EventoFacade, Evento } from '../../state/evento/evento.facade';
import { diasOfrecidos, enVentanaOperativa, etiquetaDia, hoySql } from '../../shared/utils/fecha.utils';
import { ConteoListFacade } from '../../state/conteo/conteo-list.facade';
import { ResumenEventoFacade } from '../../state/conteo/resumen-evento.facade';
import { NuevoConteoFacade } from '../../state/asignacion/nuevo-conteo.facade';
import { pararseEnAsignacion, pararseEnSucursal } from '../../state/asignacion/pararse-en-asignacion.util';
import { BuscadorService } from '../../shared/services/buscador.service';
import { NetworkService } from '../../shared/services/network.service';
import { OfertaActualizacionService } from '../../shared/services/oferta-actualizacion.service';
import { VigenciaDiaService } from '../../shared/services/vigencia-dia.service';
import { ReintentoAutomaticoService } from '../../shared/services/reintento-automatico.service';
import { ZonificacionFacade } from '../../state/zonificacion/zonificacion.facade';
import { BarraSuperiorComponent } from '../../shared/components/barra-superior/barra-superior.component';
import { SombraFinalDirective } from '../../shared/directives/sombra-final.directive';
import { formatRutDisplay } from '../../shared/utils/rut.utils';
import { APP_VERSION } from '../../core/version';


@Component({
  selector: 'app-home',
  templateUrl: './home.page.html',
  standalone: true,
  imports: [
    IonButton,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonSpinner,
    BarraSuperiorComponent,
    SombraFinalDirective,
  ],
})
export class HomePage implements ViewWillEnter {
  private router          = inject(Router);
  private auth             = inject(AuthFacade);
  private reintentoAutomatico = inject(ReintentoAutomaticoService);
  private zonificacion = inject(ZonificacionFacade);

  /* Lo que la zonificación tiene sin enviar (aviso rojo) y lo que el servidor rechazó (aviso ámbar). */
  conteoZonificacion = this.zonificacion.conteo;
  reintentandoZonificacion = signal(false);
  /* La cola de zonificación está hablando con el servidor. */
  enviandoZonificacion = this.zonificacion.enviando;
  private sucursalFacade  = inject(SucursalFacade);
  private eventoFacade    = inject(EventoFacade);
  private conteoList      = inject(ConteoListFacade);
  private pda                = inject(PdaFacade);
  private resumenFacade      = inject(ResumenEventoFacade);
  private nuevoConteo        = inject(NuevoConteoFacade);
  private buscador           = inject(BuscadorService);
  private network            = inject(NetworkService);
  private oferta             = inject(OfertaActualizacionService);
  private vigenciaDia        = inject(VigenciaDiaService);

  /* La tienda va en la barra de arriba: es el contexto de todo Inicio. */
  tituloBarra = computed(() => {
    const store = this.currentStore();
    return store ? `${store.nombre} (${store.codigoTienda})` : 'Inicio';
  });
  contextoBarra = computed(() => {
    const rut = this.auth.session()?.rutNormalizado;
    return [rut ? formatRutDisplay(rut) : null, `v${APP_VERSION}`].filter(Boolean).join(' · ');
  });

  /*
   * La jornada que se cerró sola al cambiar el día. La calcula VigenciaDiaService,
   * que es quien detecta el cambio al volver del segundo plano.
   */
  jornadaCerrada = this.vigenciaDia.jornadaCerrada;

  descartarAvisoJornadaCerrada(): void {
    this.vigenciaDia.descartarAvisoJornadaCerrada();
  }

  /*
   * Version nueva para ofrecer. La consulta se dispara al entrar a esta
   * pantalla --ver ionViewWillEnter-- porque en Inicio nunca hay un TAG
   * abierto: la app se CIERRA para instalarse, y ofrecerlo a mitad de un
   * conteo seria ofrecerle al operador perder el hilo.
   */
  hayVersionNueva     = this.oferta.ofrecible;
  versionDisponible   = this.oferta.disponible;
  descargandoVersion  = this.oferta.descargando;
  porcentajeVersion   = this.oferta.porcentaje;

  ofrecerActualizacion(): void {
    void this.oferta.ofrecer();
  }

  descartarActualizacion(): void {
    this.oferta.descartar();
  }

  /*
   * Nombre del conteo recién asignado, para señalarlo en la lista. La PDA no
   * lo selecciona sola: elegir el evento es del operador.
   */
  avisoNuevoConteo = signal<string | null>(null);

  /*
   * Reasignación de tienda sin jornada todavía armada: "¿Me toca otro
   * conteo?" puede no traer ningún conteo nuevo y aun así el SGO haber
   * movido al operador a otro local (ver ActualizarTiendaOperadorUseCase).
   * Se avisa aparte de avisoNuevoConteo porque no hay ninguna tarjeta que
   * señalar, solo un cambio de tienda.
   */
  avisoTiendaActualizada = signal<string | null>(null);

  // Consulta de trabajo nuevo cuando el conteo del evento ya se finalizó.
  buscandoConteo = this.nuevoConteo.buscando;
  sinNovedad     = this.nuevoConteo.sinNovedad;
  errorAsignacion = this.nuevoConteo.error;

  /*
   * Eventos con al menos un TAG finalizado, con su resumen calculado en vivo
   * desde sod_conteo — no se guarda ningún snapshot.
   *
   * Ya no depende de que el evento esté "cerrado": el conteo dejó de cerrarse
   * a nivel de evento, así que un evento en curso con trabajo ya finalizado
   * entra igual al historial.
   *
   * El historial se acota a la misma ventana que las tarjetas: lo de ayer ya no
   * es asunto del operador. Sin esto, "conteos finalizados" iba creciendo sin
   * fin y mezclaba jornadas.
   *
   * Tiene que ser la MISMA regla que eventosVisibles, no una parecida: si el
   * historial cortara en hoy, el operador que sigue trabajando la próxima
   * jornada vería desaparecer lo que ya finalizó.
   */
  eventosFinalizados = computed(() =>
    this.resumenFacade.conAvance()
      .filter((c) => enVentanaOperativa(c.evento.fechaProgramada))
  );

  /*
   * Paginado del historial: crece una jornada tras otra y no cabe entero en la
   * pantalla de una PDA.
   *
   * Se ordena por id descendente, no por fecha: varios conteos del mismo día
   * comparten fecha programada, y sin este criterio "los 5 primeros" dependería
   * del orden en que la base los devuelva.
   */
  private static readonly FINALIZADOS_POR_PAGINA = 5;
  private finalizadosVisibles = signal(HomePage.FINALIZADOS_POR_PAGINA);

  private finalizadosOrdenados = computed(() =>
    [...this.eventosFinalizados()].sort((a, b) => b.evento.id - a.evento.id)
  );

  finalizadosPaginados = computed(() =>
    this.finalizadosOrdenados().slice(0, this.finalizadosVisibles())
  );

  hayMasFinalizados = computed(() =>
    this.finalizadosOrdenados().length > this.finalizadosVisibles()
  );

  verMasFinalizados(): void {
    this.finalizadosVisibles.update((v) => v + HomePage.FINALIZADOS_POR_PAGINA);
  }

  currentStore  = this.sucursalFacade.currentStore;
  storeLoading  = this.sucursalFacade.loading;
  storeError    = this.sucursalFacade.error;
  noStores      = this.sucursalFacade.noStores;

  events        = this.eventoFacade.events;
  selectedEvent = this.eventoFacade.selectedEvent;

  /*
   * Los eventos que el operador puede elegir: hoy y la próxima jornada.
   *
   * Solo los ABIERTOS. Es sobre los únicos que puede actuar — los terminados
   * quedan EN_ANALISIS y los vencidos no son seleccionables— así que mostrarlos
   * agrega ruido y tarjetas atenuadas que no responden.
   *
   * Antes era uno solo, el del día. Ahora son hasta dos tarjetas porque se pidió
   * que se pueda adelantar la jornada siguiente (el lunes, si hoy es viernes).
   * Lo de ayer sigue sin ofrecerse: cada jornada la app arranca como si fuera
   * la primera.
   *
   * La ventana (enVentanaOperativa) es más ancha que eso a propósito, para no
   * perder trabajo; acá se corta a HOY y la PRÓXIMA (diasOfrecidos). Una
   * jornada vieja que quedó guardada más lejos no se muestra: el operador
   * podría elegirla por error.
   *
   * Se muestra UNA por día, la más nueva. Si el SGO dejó dos eventos abiertos
   * para la misma fecha, dos tarjetas idénticas no le dicen nada al operador y
   * elegir la equivocada manda el conteo al evento viejo.
   *
   * Ordenadas por fecha, así hoy queda siempre arriba.
   *
   * La comparación es contra la fecha LOCAL, no UTC — ver hoySql(). Con
   * toISOString() la PDA pasaba al día siguiente a las 20:00 hora Chile y el
   * evento del día desaparecía en plena jornada.
   */
  eventosVisibles = computed<Evento[]>(() => {
    const abiertos = this.events().filter(
      (e) => e.estado === 'ABIERTO' && enVentanaOperativa(e.fechaProgramada)
    );

    const masNuevoPorDia = new Map<string, Evento>();
    for (const evento of abiertos) {
      const dia = evento.fechaProgramada.slice(0, 10);
      const previo = masNuevoPorDia.get(dia);
      if (!previo || evento.id > previo.id) masNuevoPorDia.set(dia, evento);
    }

    const ofrecidos = new Set(diasOfrecidos([...masNuevoPorDia.keys()]));

    return [...masNuevoPorDia.entries()]
      .filter(([dia]) => ofrecidos.has(dia))
      .map(([, evento]) => evento)
      .sort((a, b) => a.fechaProgramada.localeCompare(b.fechaProgramada));
  });
  eventsLoading = this.eventoFacade.loading;
  eventsError   = this.eventoFacade.error;
  noEvents      = this.eventoFacade.noEvents;

  /*
   * Hoy no hay nada que contar.
   *
   * Existe porque entre noEvents() y eventosVisibles() quedaba un hueco: el
   * primero mira si la base tiene ALGÚN evento, el segundo filtra a los de HOY.
   * Con el evento de ayer todavía en la base y nada programado hoy, los dos
   * daban un resultado que no mostraba nada — el operador entraba y se
   * encontraba con la tarjeta de la tienda, un vacío y un botón gris, sin una
   * línea que le dijera qué pasaba.
   *
   * Cubre también la base recién preparada sin eventos, que antes salía como
   * píldora roja de error. No tener trabajo asignado no es un error.
   */
  sinTrabajoHoy = computed(() =>
    this.eventosVisibles().length === 0 &&
    !this.eventsLoading() &&
    !this.eventsError()
  );

  /*
   * Distingue "todavía no te asignaron" de "ya lo terminaste": si hay conteos
   * cerrados hoy, decirle que no tiene nada asignado sería mentirle. Los
   * finalizados se acotan al día, así que su sola presencia alcanza.
   */
  terminoElDeHoy = computed(() => this.eventosFinalizados().length > 0);

  constructor() {
    addIcons({ alertCircleOutline, arrowForwardOutline, businessOutline, calendarOutline, checkmarkCircle, chevronDownOutline, chevronForwardOutline, ellipseOutline, informationCircleOutline, layersOutline, syncOutline });

    // En cuanto haya tienda cargada, pide sus eventos.
    effect(() => {
      const store = this.currentStore();
      if (store) void this.eventoFacade.loadEventos(store.id);
    });

    // Cada vez que cambia la lista de eventos, recalcula el resumen de los
    // que ya quedaron CERRADO/EN_ANALISIS por el flujo real de conteo.
    effect(() => {
      this.cargarEventosFinalizados(this.events());
    });

    // El aviso de "sin novedad" es de un evento concreto: al cambiar, sobra.
    effect(() => {
      this.selectedEvent();
      this.nuevoConteo.limpiar();
    });
  }

  abrirBuscador(): void {
    this.buscador.abrir();
  }

  private cargarEventosFinalizados(eventos: Evento[]): void {
    const operadorId = this.auth.session()?.operadorId;
    const pdaId      = this.pda.pdaId();
    if (!operadorId || !pdaId) return;

    void this.resumenFacade.cargarConAvance(eventos, operadorId, pdaId);
  }

  ionViewWillEnter(): void {
    // Entrar al Inicio es un buen momento para reintentar lo que no salió (sin costo si no hay nada).
    this.reintentoAutomatico.disparar();
    void this.zonificacion.contar();

    const session = this.auth.session();

    /*
     * Las tiendas van primero y en paralelo: los dos reportes de versión
     * (detección y confirmación de instalación) necesitan currentStore, que
     * en un arranque fresco —justo el caso de la confirmación post- instalación—
     * recién se llena con esta carga. Dispararlos sin esperar hacía que el
     * reporte más importante, el de la versión recién instalada, se perdiera
     * en silencio por no tener tienda.
     */
    const tiendasCargadas = session
      ? this.sucursalFacade.loadSucursales(session.operadorId)
      : Promise.resolve();

    /*
     * Se consulta por version nueva ACA y no en el arranque de la app: entrar a
     * Inicio es la senial de que el operador no esta contando. El servicio
     * espacia las consultas, asi que entrar y salir varias veces no le pega al
     * servidor cada vez.
     *
     * Sin await y sin catch: si falla, no se ofrece nada y listo. Una consulta
     * de version no puede demorar ni romper la carga de la pantalla.
     */
    void tiendasCargadas.then(() => {
      void this.oferta.buscarEnSilencio();
      void this.oferta.confirmarInstalacion();
    });

    if (!session) return;

    const pdaId = this.pda.pdaId();
    if (pdaId) void this.conteoList.load(session.operadorId, pdaId);
  }

  /*
   * Compara solo la fecha (YYYY-MM-DD), ignorando la hora — un evento de "hoy"
   * siempre es seleccionable.
   *
   * El "hoy" es el local de la PDA, no el UTC. Con toISOString() la PDA pasaba
   * al día siguiente a las 20:00 hora Chile (UTC−4) y el evento del día quedaba
   * marcado como vencido durante las últimas 4 horas del turno, justo cuando el
   * operador todavía estaba contando.
   */
  /*
   * "Hoy", "Mañana" o el día de la semana ("Lun 12/10") para la tarjeta.
   *
   * Con dos jornadas en pantalla, la fecha sola no alcanza: obliga al operador
   * a saber qué día es y a comparar dos strings casi idénticos —2026-08-28 y
   * 2026-08-29— en la pantalla chica de una PDA, muchas veces con guantes y
   * apurado. Elegir mal manda el conteo a la jornada equivocada. Un viernes la
   * próxima es el lunes: "Mañana" sería mentira, así que se dice el día.
   */
  diaRelativo(evento: Evento): string {
    return etiquetaDia(evento.fechaProgramada);
  }

  /*
   * El mismo nombre de día que usan las tarjetas, para el aviso de la jornada
   * cerrada: que la jornada de un viernes se llame "Vie 09/10" en un lugar y
   * "2026-10-09" en otro obliga al operador a reconocerla dos veces.
   */
  nombreDia(dia: string): string {
    return etiquetaDia(dia);
  }

  esVencido(evento: Evento): boolean {
    return evento.fechaProgramada.slice(0, 10) < hoySql();
  }

  esCerrado(evento: Evento): boolean {
    return evento.estado === 'CERRADO';
  }

  /*
   * No se puede seleccionar un evento vencido, cerrado o en análisis (en
   * análisis = PDA bloqueada esperando respuesta del SGO).
   *
   * SÍ se puede cambiar de una jornada a otra mientras no se haya empezado a
   * contar. Acá había además una regla que lo impedía —"si ya hay uno elegido y
   * es distinto, no dejar cambiar"— que era inofensiva cuando se mostraba un
   * solo evento y encierra al operador en el primer toque ahora que son dos.
   *
   * Quién impide cambiar de jornada a mitad de un trabajo es noSesionActivaGuard,
   * que bloquea /home entero mientras haya un conteo EN_CURSO. O sea que estar
   * en esta pantalla ya prueba que no hay ningún TAG abierto. La guarda además
   * cubre el botón atrás de Android y los deep links, que una condición en el
   * componente no puede ver.
   */
  puedeSeleccionar(evento: Evento): boolean {
    return !this.esVencido(evento) && !this.esCerrado(evento) && !this.enAnalisis(evento);
  }

  private static readonly ESTADO_LABELS: Record<Evento['estado'], string> = {
    ABIERTO:     'Abierto',
    EN_ANALISIS: 'En análisis',
    RECONTEO:    'Reconteo',
    CERRADO:     'Cerrado',
  };

  estadoEfectivoLabel(evento: Evento): string {
    return HomePage.ESTADO_LABELS[evento.estado];
  }

  enAnalisis(evento: Evento): boolean {
    return evento.estado === 'EN_ANALISIS';
  }

  selectEvento(evento: Evento): void {
    if (!this.puedeSeleccionar(evento)) return;
    this.eventoFacade.selectEvento(evento);
    // Ya eligió: el aviso cumplió su función.
    this.avisoNuevoConteo.set(null);
    this.avisoTiendaActualizada.set(null);
  }

  continue(): void {
    if (!this.selectedEvent()) return;
    this.router.navigate(['/counting-tag']);
  }

  /* "Reintentar ahora": saca la cola de zonificación sin esperar al próximo disparador. */
  async reintentarZonificacion(): Promise<void> {
    if (this.reintentandoZonificacion()) return;
    this.reintentandoZonificacion.set(true);
    try {
      await this.zonificacion.reintentarAhora();
    } catch (err) {
      console.error('[Home] no se pudo reintentar la zonificación:', err);
    } finally {
      this.reintentandoZonificacion.set(false);
    }
  }

  revisarRechazadosZonificacion(): void {
    void this.router.navigate(['/zonificacion/rechazados']);
  }

  /* Entrada al módulo de zonificación: la lista de agendas del operador. */
  irAZonificacion(): void {
    void this.router.navigate(['/zonificacion']);
  }

  /*
   * No hay nada asignado para trabajar (sinTrabajoHoy): acá se le pregunta al
   * SGO si hay algo nuevo, que puede ser de otra jornada o de otra tienda.
   */
  async buscarNuevoConteo(): Promise<void> {
    const session = this.auth.session();
    if (!session) return;

    const { asignacion, tiendaVigente } = await this.nuevoConteo.buscar(session);
    if (asignacion) {
      await pararseEnAsignacion(asignacion, this.sucursalFacade, this.eventoFacade, session.operadorId);

      /*
       * No se selecciona ni se navega: el operador elige su evento y decide
       * cuándo entrar a contar, igual que al empezar la jornada. El aviso
       * está para que no tenga que adivinar cuál de la lista es el nuevo.
       */
      this.avisoNuevoConteo.set(asignacion.nombre);
      return;
    }

    /*
     * Sin conteo nuevo, la tienda puede haber cambiado igual: el SGO reasigna
     * la tienda y arma la jornada en pasos separados. Sin este chequeo, el
     * operador se quedaba viendo la lista (vacía) de la tienda vieja.
     */
    const actual = this.sucursalFacade.currentStore();
    if (tiendaVigente && (!actual || actual.id !== tiendaVigente.sucursalId)) {
      await pararseEnSucursal(tiendaVigente.sucursalId, this.sucursalFacade, this.eventoFacade, session.operadorId);
      this.avisoTiendaActualizada.set(tiendaVigente.nombreTienda);
    }
  }

}
