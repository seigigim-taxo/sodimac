import { Component, inject, isDevMode, signal, computed, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ViewWillEnter } from '@ionic/angular';
import {
  AlertController,
  IonButton,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInput,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  ToastController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, alertCircleOutline, chevronDownOutline, chevronUpOutline, closeCircleOutline, flagOutline, removeOutline, searchOutline, statsChartOutline, syncOutline, timeOutline, trashOutline, banOutline, checkmarkOutline, warningOutline } from 'ionicons/icons';
import { ScanComponent, CodigoCapturado } from '../../../shared/components/scan/scan.component';
import { MedioCaptura } from '../../../domain/conteo/models/medio-captura.model';
import { EventoFacade } from '../../../state/evento/evento.facade';
import { AuthFacade } from '../../../state/auth/auth.facade';
import { PdaFacade } from '../../../state/pda/pda.facade';
import { ZonaFacade } from '../../../state/zona/zona.facade';
import { ConteoFacade } from '../../../state/conteo/conteo.facade';
import { ConteoListFacade } from '../../../state/conteo/conteo-list.facade';
import { ResumenEventoFacade, ResumenEvento } from '../../../state/conteo/resumen-evento.facade';
import { AjustesFacade } from '../../../state/ajustes/ajustes.facade';
import { BuscadorService } from '../../../shared/services/buscador.service';
import { AvisoSincronizacionService } from '../../../shared/services/aviso-sincronizacion.service';
import { BeepService } from '../../../shared/services/beep.service';
import { AlertaSonidoService } from '../../../shared/services/alerta-sonido.service';
import { BarraSuperiorComponent } from '../../../shared/components/barra-superior/barra-superior.component';
import { SombraFinalDirective } from '../../../shared/directives/sombra-final.directive';
import { crearDespliegue } from '../../../shared/utils/despliegue.utils';
import { CardColapsableComponent } from '../../../shared/components/card-colapsable/card-colapsable.component';

/*
 * Pantalla de conteo (SKU + cantidad) del TAG/zona elegidos en la pantalla
 * anterior. Persiste contra sod_conteo vía ConteoFacade.
 *
 * No distingue conteo de reconteo: es el mismo trabajo. Lo que cambia entre
 * rondas es la MUESTRA (más acotada en un reconteo), y eso es un dato que llega
 * por sod_muestra de la iteración activa — no una variante de esta pantalla.
 */

interface ItemVista { productoId: number; sku: string; descripcion: string; cantidad: number; }

/*
 * Una fila de la lista "Productos de este TAG": es una LECTURA, no el agregado
 * por SKU. Escanear 1234x con 12, después 1234x con 5, son dos filas. Los +/-
 * y el tacho operan sobre la lectura; el total del SKU se recalcula aparte para
 * la confirmación de "0 unidades".
 */
interface LecturaVista {
  lecturaId:     number;
  productoId:    number;
  sku:           string;
  descripcion:   string;
  /* Lo que efectivamente se leyó: puede ser el SKU o un código de barras. Null en los ajustes con +/-. */
  codigoLectura: string | null;
  cantidad:      number;
}

/*
 * Resultado del último escaneo, para el banner bajo el escáner:
 *  - OK                → registrado
 *  - FUERA_DE_MUESTRA  → el SKU no pertenece a la muestra de esta iteración
 *  - ERROR             → el SKU era válido pero la escritura falló; `mensaje`
 *                        trae el detalle real.
 */
interface ResultadoScan {
  sku: string;
  estado: 'OK' | 'FUERA_DE_MUESTRA' | 'ERROR';
  mensaje?: string;
  descripcion?: string | null;
  /*
   * El código de barras del producto, solo cuando estado es 'OK' y el producto
   * tiene uno. `sku` ya es siempre el SKU real (no "lo que se escaneó"), así
   * que esto es lo único que falta para ver los dos códigos sea cual sea el
   * que se usó para escanear.
   */
  codigoBarras?: string | null;
  /*
   * true si lo que efectivamente se escaneó/tipeó fue el código de barras (no
   * el SKU). El banner siempre muestra primero, de izquierda a derecha, lo que
   * el operador acaba de leer — así ve de inmediato que coincide con lo que
   * tiene en la mano — y recién después el otro código como referencia.
   */
  codigoBarrasEscaneado?: boolean;
  /* true cuando la lectura ya quedó escrita; en modo cantidad primero solo se reconoce. */
  registrado?: boolean;
}

/*
 * Única fuente de verdad de "¿este resultado es un fallo?" — la usan tanto el
 * tinte de fondo como el beep. Antes cada uno decidía por su cuenta (uno por
 * descarte de 'OK', el otro enumerando 'FUERA_DE_MUESTRA'/'ERROR' a mano); un
 * tercer estado nuevo en ResultadoScan hubiera exigido acordarse de actualizar
 * los dos por separado.
 */
function esFallo(estado: ResultadoScan['estado']): boolean {
  return estado !== 'OK';
}

@Component({
  selector: 'app-counting-page',
  templateUrl: './counting.page.component.html',
  standalone: true,
  imports: [
    ScanComponent,
    IonButton,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonInput,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    BarraSuperiorComponent,
    SombraFinalDirective,
    CardColapsableComponent,
  ],
})
export class CountingPageComponent implements ViewWillEnter {
  private router            = inject(Router);
  private alertController   = inject(AlertController);
  private toastController   = inject(ToastController);
  private eventoFacade      = inject(EventoFacade);
  private auth              = inject(AuthFacade);
  private pda               = inject(PdaFacade);
  private zonaFacade        = inject(ZonaFacade);
  private conteo            = inject(ConteoFacade);
  private conteoList        = inject(ConteoListFacade);
  private resumenFacade     = inject(ResumenEventoFacade);
  private ajustes           = inject(AjustesFacade);
  private buscador          = inject(BuscadorService);
  private avisoSync         = inject(AvisoSincronizacionService);
  private beep              = inject(BeepService);
  private alertaSonido      = inject(AlertaSonidoService);

  sesionCargando = this.conteo.loading;

  private scanComp      = viewChild(ScanComponent);
  private cantidadInput = viewChild<IonInput>('cantidadInput');

  /*
   * Con qué modo cae este TAG. No es un signal propio: se lee directo de
   * AjustesFacade, que es lo que lo hace pegajoso entre TAGs y no solo dentro
   * de esta pantalla — este componente se destruye y se vuelve a crear cada
   * vez que se navega a /counting-tag y de vuelta, así que un signal local
   * perdería el valor justo en el momento en que se supone que lo mantiene.
   */
  modoCaptura = this.ajustes.modoCapturaPreferido;
  /*
   * SKU leído en modo 'cantidad' que todavía espera las unidades, junto con
   * cómo entró. null = no hay captura abierta.
   *
   * El medio viaja con el código y no se recalcula al guardar: describe cómo
   * llegó el SKU, y eso ya ocurrió. Que la cantidad se tipee después no lo
   * cambia.
   */
  skuPendiente = signal<CodigoCapturado | null>(null);

  /* Mientras se busca en SQLite el código recién escaneado (modo 'cantidad'). */
  private resolviendoCodigo = signal(false);

  /*
   * A partir de acá se pregunta antes de escribir. Es un umbral de referencia,
   * no un límite del negocio: un SKU puede legítimamente pasar de 100
   * unidades, así que esto no bloquea, solo confirma.
   */
  readonly CANTIDAD_ALTA = 100;

  // Aviso en la propia tarjeta, mientras tipea: llega antes que el diálogo del guardado.
  cantidadEsAlta = computed(() => (this.cantidad() ?? 0) >= this.CANTIDAD_ALTA);

  /*
   * El escáner se bloquea siempre que no haya una sesión utilizable, no solo
   * mientras carga: si init() falla, `loading` vuelve a false igual y el
   * escáner quedaría aceptando lecturas contra nada.
   *
   * También mientras hay un SKU esperando cantidad: con pistola de teclado, un
   * segundo disparo pisaría el código a medio registrar sin que nadie lo note.
   */
  escanerBloqueado = computed(() =>
    this.sesionCargando() || !this.conteo.enCurso() || this.skuPendiente() !== null || this.resolviendoCodigo()
  );

  /*
   * Falla al abrir la sesión. Se muestra como banner y no como toast porque no
   * se resuelve sola: el operador tiene que reintentar o salir.
   */
  errorSesion = computed(() =>
    !this.sesionCargando() && !this.conteo.enCurso() ? this.conteo.error() : null
  );

  currentEvent = this.eventoFacade.selectedEvent;
  tagActual    = this.zonaFacade.tagValue;
  zonaActual   = computed<{ nombre: string; descripcion: string | null } | null>(() => {
    const z = this.zonaFacade.selectedZone();
    return z ? { nombre: z.nombre, descripcion: z.descripcion } : null;
  });

  /*
   * NULL, no 1: el campo arranca VACÍO en cada SKU.
   *
   * Con un 1 precargado, el operador que tipea sobre el campo sin borrarlo
   * primero termina con un 1 adelante --escribe 5 y queda 15--, y el que
   * simplemente confirma registra una unidad que nunca contó. Vacío obliga a
   * declarar la cantidad, que es justamente el punto de este modo.
   */
  cantidad    = signal<number | null>(null);
  busquedaSku = signal('');
  lastScan    = signal<ResultadoScan | null>(null);
  /*
   * Solo el estado del destello, no el resultado entero: vive menos que
   * lastScan y por eso no puede derivarse de el.
   */
  private destelloScan = signal<ResultadoScan['estado'] | null>(null);
  private lastScanTimeoutId: ReturnType<typeof setTimeout> | undefined;

  finalizando = signal(false);

  // Resumen de avance del evento: panel expandible que muestra el progreso global
  resumenVisible = signal(false);
  resumenEvento = signal<ResumenEvento | null>(null);
  resumenCargando = signal(false);

  itemsView = computed<ItemVista[]>(() => this.conteo.items().map((i) => ({
    productoId:  i.productoId,
    sku:         i.sku,
    descripcion: i.descripcion ?? i.sku,
    cantidad:    i.cantidadFisica,
  })));

  // Lista de la pantalla: una fila por lectura, en orden de captura.
  lecturasView = computed<LecturaVista[]>(() => this.conteo.lecturas().map((l) => ({
    lecturaId:     l.lecturaId,
    productoId:    l.productoId,
    sku:           l.sku,
    descripcion:   l.descripcion ?? l.sku,
    codigoLectura: l.codigoLectura,
    cantidad:      l.cantidad,
  })));

  // Total de unidades de un SKU: suma de todas sus lecturas. Lo usa la
  // confirmación de "0 unidades", que mira el SKU entero, no la lectura suelta.
  private totalDelSku(productoId: number): number {
    return this.lecturasView()
      .filter((l) => l.productoId === productoId)
      .reduce((sum, l) => sum + l.cantidad, 0);
  }

  /*
   * true si este TAG se reabrió solo al re-escanearlo (estaba FINALIZADO, sin
   * sincronizar) — mismo flag que ya usa la recuperación tras un reinicio de
   * la app, IniciarSesionConteoUseCase.recovered. Se usa para avisar
   * "retomando este TAG" en vez de dejarlo pasar en silencio.
   */
  tagRetomado = this.conteo.recovered;

  /*
   * Lo ya contado en un TAG SINCRONIZADO que coincidió con este — de solo
   * lectura, para comparar sin poder tocarlo. Vacío cuando no hay ninguno.
   *
   * Sale de sod_conteo_detalle (vía ConteoFacade.referenciaSincronizada), que
   * ya es el agregado por SKU: un detalle es único por producto dentro del
   * TAG, así que dos capturas del mismo SKU ya llegan sumadas en una sola
   * fila acá. Es la vista de "Por SKU" — total por producto.
   */
  referenciaSincronizadaPorSku = computed<ItemVista[]>(() => this.conteo.referenciaSincronizada().map((i) => ({
    productoId:  i.productoId,
    sku:         i.sku,
    descripcion: i.descripcion ?? i.sku,
    cantidad:    i.cantidadFisica,
  })));

  /*
   * La MISMA referencia, pero fila por captura real (sod_conteo_lectura) en
   * vez del agregado por SKU: escanear el mismo SKU en dos lecturas separadas
   * (12 y después 5) da acá DOS filas, no una de 17. Es la vista de "Por
   * lectura" — qué se escaneó, y cuándo.
   *
   * Antes esta pestaña mostraba referenciaSincronizadaPorSku por error (el
   * agregado), así que dos capturas del mismo SKU se veían como una sola fila
   * — de ahí el bug reportado de "4 lecturas, 3 filas".
   */
  referenciaSincronizadaPorLectura = computed<ItemVista[]>(() => this.conteo.referenciaSincronizadaLecturas().map((l) => ({
    productoId:  l.productoId,
    sku:         l.sku,
    descripcion: l.descripcion ?? l.sku,
    cantidad:    l.cantidad,
  })));

  hayReferenciaSincronizada = computed(() => this.referenciaSincronizadaPorSku().length > 0);
  // Pegajoso solo mientras dura la card visible: no hay razón para recordarlo entre TAGs.
  referenciaSincronizadaVista = signal<'lectura' | 'sku'>('lectura');

  // Busca en dónde quedó un SKU dentro de este TAG viejo — no afecta el conteo, solo la vista.
  referenciaBusqueda = signal('');

  referenciaSincronizadaPorSkuFiltrado = computed(() => {
    const q = this.referenciaBusqueda().trim().toUpperCase();
    const base = this.referenciaSincronizadaPorSku();
    if (!q) return base;
    return base.filter((i) => i.sku.toUpperCase().includes(q) || i.descripcion.toUpperCase().includes(q));
  });

  referenciaSincronizadaPorLecturaFiltrado = computed(() => {
    const q = this.referenciaBusqueda().trim().toUpperCase();
    const base = this.referenciaSincronizadaPorLectura();
    if (!q) return base;
    return base.filter((i) => i.sku.toUpperCase().includes(q) || i.descripcion.toUpperCase().includes(q));
  });

  // La lista activa según la pestaña, ya filtrada — evita repetir el ternario en cada consumidor.
  private referenciaSincronizadaActivaFiltrada = computed(() =>
    this.referenciaSincronizadaVista() === 'sku'
      ? this.referenciaSincronizadaPorSkuFiltrado()
      : this.referenciaSincronizadaPorLecturaFiltrado()
  );
  referenciaSinResultados = computed(() =>
    this.referenciaBusqueda().trim() !== '' && this.referenciaSincronizadaActivaFiltrada().length === 0
  );

  // Paginado de la referencia: arranca en 5 y crece de 5 en 5 con "Ver más", mismo patrón que itemsPaginados.
  private readonly REFERENCIA_PAGE_SIZE = 5;
  referenciaVisibleCount = signal(this.REFERENCIA_PAGE_SIZE);

  referenciaSincronizadaPorSkuPaginado = computed(() => this.referenciaSincronizadaPorSkuFiltrado().slice(0, this.referenciaVisibleCount()));
  referenciaSincronizadaPorLecturaPaginado = computed(() => this.referenciaSincronizadaPorLecturaFiltrado().slice(0, this.referenciaVisibleCount()));

  // Cuenta contra el total (filtrado) de la pestaña activa: cada una pagina por separado.
  hayMasReferencia = computed(() => this.referenciaSincronizadaActivaFiltrada().length > this.referenciaVisibleCount());

  verMasReferencia(): void {
    this.referenciaVisibleCount.update((v) => v + this.REFERENCIA_PAGE_SIZE);
  }

  onReferenciaBusquedaInput(event: Event): void {
    const value = (event as CustomEvent<{ value: string | null }>).detail.value ?? '';
    this.referenciaBusqueda.set(value);
    this.referenciaVisibleCount.set(this.REFERENCIA_PAGE_SIZE);
  }

  onReferenciaVistaChange(event: Event): void {
    const value = (event as CustomEvent<{ value: string }>).detail.value;
    this.referenciaSincronizadaVista.set(value === 'sku' ? 'sku' : 'lectura');
    // Cambiar de pestaña vuelve a colapsar: "Ver más" de una no debe heredarse a la otra.
    this.referenciaVisibleCount.set(this.REFERENCIA_PAGE_SIZE);
  }
  /*
   * Fecha de esa sincronización, para que no se confunda con el conteo de
   * ahora. getBySesion ordena por fecha_hora DESC, así que el primer item ya
   * es el más reciente.
   */
  fechaReferenciaSincronizada = computed(() => this.conteo.referenciaSincronizada()[0]?.fechaHora ?? null);
  referenciaSincronizadaVisible = signal(false);

  toggleReferenciaSincronizada(): void {
    this.referenciaSincronizadaVisible.update((v) => !v);
  }

  /*
   * Color de fondo de toda la pantalla, atado al mismo lastScan que el banner.
   *
   * Con pistola el operador no mira el texto: mira el producto. Un cambio de
   * color ocupa toda la pantalla y se percibe por el rabillo del ojo, que es
   * lo unico que llega a registrar entre disparo y disparo.
   *
   * Va translucido sobre el degradado normal --no lo reemplaza-- para que la
   * pantalla siga siendo legible mientras dura.
   *
   * Dura MENOS que el banner de texto: ver DESTELLO_MS.
   */
  fondoScan = computed(() => {
    const estado = this.destelloScan();
    if (!estado) return 'var(--app-bg-gradient)';

    const tinte = esFallo(estado)
      ? 'rgba(239, 68, 68, 0.22)'
      : 'rgba(45, 190, 120, 0.22)';

    return `linear-gradient(${tinte}, ${tinte}), var(--app-bg-gradient)`;
  });

  /* Marco de la pantalla, junto con el tinte de fondoScan. */
  destello = computed<'ok' | 'mal' | null>(() => {
    const estado = this.destelloScan();
    return estado ? (esFallo(estado) ? 'mal' : 'ok') : null;
  });

  /* Lista de cero o un elemento: así cada lectura nueva vuelve a entrar en pantalla. */
  lecturaReciente = computed(() => {
    const scan = this.lastScan();
    return scan ? [scan] : [];
  });

  zonaTexto = computed(() => {
    const zona = this.zonaActual();
    return zona ? zona.descripcion || zona.nombre : null;
  });

  totalItems    = computed(() => this.itemsView().length);
  // Q contado del tag en curso: suma de unidades escaneadas, no cantidad de SKU distintos.
  totalUnidades = computed(() => this.itemsView().reduce((sum, i) => sum + i.cantidad, 0));
  resumenDato = computed(() => `${this.totalItems()} SKU · ${this.totalUnidades()} prod.`);

  // Filtra la lista de lecturas por SKU o descripción — no afecta el conteo, solo la vista.
  itemsFiltrados = computed(() => {
    const q = this.busquedaSku().trim().toUpperCase();
    const base = this.lecturasView();
    if (!q) return base;
    return base.filter((l) => l.sku.includes(q) || l.descripcion.toUpperCase().includes(q));
  });

  // Paginado de la lista visible: arranca en 5 y crece de 5 en 5 con "Ver más".
  private readonly PAGE_SIZE = 5;
  visibleCount   = signal(this.PAGE_SIZE);
  itemsPaginados = computed(() => this.itemsFiltrados().slice(0, this.visibleCount()));
  hayMasItems    = computed(() => this.itemsFiltrados().length > this.visibleCount());
  despliegue     = crearDespliegue(this.itemsPaginados);

  verMasItems(): void {
    this.visibleCount.update((v) => v + this.PAGE_SIZE);
  }

  constructor() {
    addIcons({ addOutline, alertCircleOutline, banOutline, checkmarkOutline, chevronDownOutline, chevronUpOutline, closeCircleOutline, flagOutline, removeOutline, searchOutline, statsChartOutline, syncOutline, timeOutline, trashOutline, warningOutline });
  }

  abrirBuscador(): void {
    this.buscador.abrir();
  }

  private sesionInicializada: number | null = null;

  // Porcentaje de avance de la muestra: SKUs contados / total de la muestra * 100
  porcentajeAvance = computed(() => {
    const resumen = this.resumenEvento();
    if (!resumen || resumen.totalMuestra === 0) return 0;
    return Math.round((resumen.contados / resumen.totalMuestra) * 100);
  });

  async toggleResumen(): Promise<void> {
    const nuevoEstado = !this.resumenVisible();
    this.resumenVisible.set(nuevoEstado);

    // Si se está abriendo y no hay datos cargados, cargar el resumen
    if (nuevoEstado && !this.resumenEvento()) {
      await this.cargarResumen();
    }
  }

  private async cargarResumen(): Promise<void> {
    const evento = this.currentEvent();
    const operadorId = this.auth.session()?.operadorId;
    const pdaId = this.pda.pdaId();

    if (!evento || !operadorId || !pdaId) return;

    this.resumenCargando.set(true);
    try {
      await this.resumenFacade.cargarAvance(evento.id, operadorId, pdaId);
      this.resumenEvento.set(this.resumenFacade.avance());
    } finally {
      this.resumenCargando.set(false);
    }
  }

  /*
   * La inicialización va acá y no en el constructor: si Ionic reutiliza la
   * instancia, el constructor no vuelve a correr y se seguiría contando contra
   * la ubicación anterior. La comparación con `sesionInicializada` evita el otro
   * extremo — volver desde el resumen no puede reiniciar un conteo en curso.
   */
  async ionViewWillEnter(): Promise<void> {
    const ubicacionId = this.zonaFacade.ubicacionId();
    const operadorId  = this.auth.session()?.operadorId;
    const pdaId       = this.pda.pdaId();

    await this.eventoFacade.refreshSelected();
    const evento = this.currentEvent();

    if (isDevMode()) {
      console.log('[CountingPage] ionViewWillEnter', { evento, ubicacionId });
    }

    // Si el evento cambió a EN_ANALISIS o CERRADO (ej: desde otra PDA), redirigir a home
    if (evento?.estado === 'EN_ANALISIS' || evento?.estado === 'CERRADO') {
      this.router.navigate(['/home']);
      return;
    }

    if (!evento || !ubicacionId || !operadorId || !pdaId) return;

    // La ronda se resuelve en cada entrada: la franja de color y el número que ve
    // el operador no pueden depender de que haya pasado antes por otra pantalla.
    void this.conteoList.cargarIteracionActiva(evento.id);
    /*
     * Se exige además que la sesión siga viva en el facade: si algo la soltó por
     * fuera (reiniciar la base local), la ubicación puede volver a tener el mismo
     * id y este atajo dejaría la pantalla sin sesión, escaneando contra nada.
     */
    if (ubicacionId === this.sesionInicializada && this.conteo.enCurso()) return;

    this.sesionInicializada = ubicacionId;
    /*
     * Se espera de verdad: abrir la sesión encadena varias consultas (resolver
     * la ronda, cargar el mapa de SKU de la muestra) y hasta que terminan
     * ConteoFacade.scan() no tiene sesión y devuelve 'rechazado'. Sin este
     * await, un disparo de pistola apenas entrar se perdía y encima se le
     * mostraba al operador como "fuera de muestra".
     *
     * El escáner queda bloqueado mientras tanto — ver [locked] en el template.
     */
    await this.conteo.init(evento.id, ubicacionId, operadorId, pdaId, this.zonaFacade.ubicacionSincronizadaId());

    // Precargar el resumen de avance si ya está visible
    if (this.resumenVisible()) {
      void this.cargarResumen();
    }
  }

  onBusquedaInput(event: Event): void {
    const value = (event as CustomEvent<{ value: string | null }>).detail.value ?? '';
    this.busquedaSku.set(value);
    this.visibleCount.set(this.PAGE_SIZE);
  }

  onCantidadInput(event: Event): void {
    const crudo = (event as CustomEvent<{ value: string | null }>).detail.value ?? '';

    /*
     * Vacío queda en null y NO cae a 1: el operador que borra el campo para
     * escribir de nuevo veía reaparecer un 1 debajo del cursor.
     */
    if (crudo.trim() === '') {
      this.cantidad.set(null);
      return;
    }

    const value = Number(crudo);
    this.cantidad.set(Number.isFinite(value) && value >= 0 ? Math.floor(value) : null);
  }

  async onModoChange(event: Event): Promise<void> {
    const value = (event as CustomEvent<{ value: string }>).detail.value;
    if (value !== 'uno' && value !== 'cantidad') return;
    if (value === this.modoCaptura()) return;
    await this.ajustes.setModoCapturaPreferido(value);
    // Cambiar de modo con una captura a medias la descarta: nada se escribió todavía.
    this.cerrarCaptura();
  }

  async onScanSku(capturado: CodigoCapturado): Promise<void> {
    const codigo = capturado.codigo.trim().toUpperCase();

    if (this.modoCaptura() === 'uno') {
      await this.registrar(codigo, 1, capturado.medio);
      return;
    }

    /*
     * Se valida acá y no al guardar: pedirle las unidades para recién entonces
     * avisarle que el SKU no pertenece a la muestra es trabajo tirado.
     */
    /*
     * El código ya no se busca en un mapa en memoria sino en SQLite: es una
     * consulta de milisegundos, pero asíncrona. Se bloquea el escáner mientras
     * dura —igual que cuando hay un SKU esperando cantidad— para que un
     * segundo disparo no pise a este antes de que quede resuelto.
     *
     * Una sola consulta sirve para las dos cosas: validar la muestra y armar
     * el feedback de más abajo.
     */
    this.resolviendoCodigo.set(true);
    let info: Awaited<ReturnType<ConteoFacade['infoProductoDe']>>;
    try {
      info = await this.conteo.infoProductoDe(codigo);
    } finally {
      this.resolviendoCodigo.set(false);
    }

    if (!info) {
      this.setLastScan({ sku: codigo, estado: 'FUERA_DE_MUESTRA' });
      this.scanComp()?.limpiar();
      return;
    }

    /*
     * Destello y banner verde ya acá, apenas se reconoce el SKU — igual que en
     * modo "uno". Todavía no se escribió nada (falta la cantidad), pero el
     * operador con pistola mira la pantalla por el rabillo del ojo entre
     * disparo y disparo, y esperar hasta guardar dejaba el modo "cantidad" sin
     * ninguna señal en el momento que sí importa: el del escaneo.
     */
    this.setLastScan({
      sku: info.sku,
      estado: 'OK',
      descripcion: info.descripcion,
      codigoBarras: info.codigoBarras,
      codigoBarrasEscaneado: info.codigoBarras === info.codigoResuelto,
    });

    this.cantidad.set(null);
    this.skuPendiente.set({ codigo, medio: capturado.medio });
    // El foco lo cede ScanComponent vía [cederFoco]; acá se lo lleva la cantidad.
    setTimeout(() => void this.cantidadInput()?.setFocus(), 60);
  }

  async guardarCantidad(): Promise<void> {
    const pendiente = this.skuPendiente();
    if (pendiente === null) return;

    /*
     * Sin cantidad declarada no se escribe nada y la captura sigue abierta.
     * Cero SÍ es válido --es la forma de declarar que del SKU no hay unidades--
     * y por eso se compara contra null y no por falsy.
     */
    const cantidad = this.cantidad();
    if (cantidad === null) {
      void this.cantidadInput()?.setFocus();
      return;
    }

    // Si no se registró (canceló una confirmación) la captura sigue abierta: el
    // operador corrige la cantidad en vez de volver a leer el SKU.
    if (!(await this.registrar(pendiente.codigo, cantidad, pendiente.medio))) return;

    this.cerrarCaptura();
  }

  cancelarCaptura(): void {
    this.cerrarCaptura();
  }

  private cerrarCaptura(): void {
    this.skuPendiente.set(null);
    // Vacío, no 1: es el reset que prepara el campo para el SKU siguiente.
    this.cantidad.set(null);
    // Devuelve el foco al escáner: sin esto el operador tiene que tocar la
    // pantalla entre lectura y lectura y la pistola deja de servir.
    this.scanComp()?.limpiar();
  }

  /*
   * Punto único de escritura de los dos modos. Devuelve false solo cuando el
   * operador canceló una confirmación de cantidad (cero o inusualmente alta) —
   * un rechazo por muestra o una falla de escritura sí cierran el ciclo, con su
   * banner.
   */
  private async registrar(codigo: string, cantidad: number, medio: MedioCaptura): Promise<boolean> {
    if (!(await this.confirmarCantidad(codigo, cantidad))) return false;

    const resultado = await this.conteo.scan(codigo, cantidad, medio);
    if (resultado === 'error') {
      this.setLastScan({ sku: codigo, estado: 'ERROR', mensaje: this.conteo.error() ?? 'No se pudo registrar el scan' });
    } else {
      const info = resultado === 'valido' ? await this.conteo.infoProductoDe(codigo) : null;
      this.setLastScan({
        sku: info?.sku ?? codigo,
        estado: resultado === 'valido' ? 'OK' : 'FUERA_DE_MUESTRA',
        registrado: resultado === 'valido',
        descripcion: info?.descripcion,
        codigoBarras: info?.codigoBarras,
        codigoBarrasEscaneado: info?.codigoBarras === info?.codigoResuelto,
      });

      // Si el resumen está visible, recargarlo para actualizar el % de avance
      if (this.resumenVisible() && resultado === 'valido') {
        void this.cargarResumen();
      }
    }
    return true;
  }

  /*
   * Dos controles sobre el mismo número, por motivos opuestos:
   *
   *  - 0     → es una declaración válida (producto vendido o despachado), pero
   *            también el resultado típico de un borrado accidental.
   *  - ≥2000 → es posible (tornillería a granel), pero también el resultado
   *            típico de un dedo de más: 2000 donde iban 20.
   *
   * Ninguno bloquea: preguntan y siguen si el operador confirma. Un tope duro
   * dejaría fuera conteos legítimos y el operador terminaría partiéndolos en
   * pedazos para esquivarlo, que es peor que el dato alto.
   */
  private confirmarCantidad(codigo: string, cantidad: number): Promise<boolean> {
    if (cantidad === 0) {
      return this.preguntar('Confirmar cantidad', `¿Confirmas que ${codigo} tiene 0 unidades?`);
    }
    if (cantidad >= this.CANTIDAD_ALTA) {
      return this.preguntar(
        'Cantidad inusualmente alta',
        `Vas a registrar ${cantidad} unidades de ${codigo}. Revisa que no sea un error de tipeo.`
      );
    }
    return Promise.resolve(true);
  }

  private preguntar(header: string, message: string): Promise<boolean> {
    // El operador suele estar mirando la pistola o el producto, no la
    // pantalla — sin sonido, un popup de confirmación pasa inadvertido.
    this.alertaSonido.sonar();
    return new Promise((resolve) => {
      this.alertController.create({
        header,
        message,
        buttons: [
          { text: 'Cancelar', role: 'cancel', handler: () => resolve(false) },
          { text: 'Confirmar', role: 'confirm', handler: () => resolve(true) },
        ],
      }).then((alert) => {
        // Cerrar tocando fuera del alert no dispara ningún handler: sin esto la
        // promesa quedaba colgada y el scan no terminaba nunca.
        void alert.onDidDismiss().then(() => resolve(false));
        return alert.present();
      });
    });
  }

  /*
   * El destello del fondo dura poco; el aviso de texto NO se va.
   *
   * Son dos cosas distintas y por eso tienen tiempos distintos:
   *
   *   - El COLOR es la senal de que algo acaba de pasar. Tiene que ser breve,
   *     porque si se queda deja de significar "recien" y con lecturas seguidas
   *     la pantalla vive tenida.
   *
   *   - El TEXTO es el registro de la ultima lectura. Se queda con su valor
   *     hasta que llegue otra: el operador que levanta la vista treinta
   *     segundos despues todavia puede confirmar que ese SKU entro, o por que
   *     no entro.
   */
  private readonly DESTELLO_MS = 3000;

  private setLastScan(scan: ResultadoScan): void {
    clearTimeout(this.lastScanTimeoutId);
    this.lastScan.set(scan);
    this.destelloScan.set(scan.estado);
    this.lastScanTimeoutId = setTimeout(() => this.destelloScan.set(null), this.DESTELLO_MS);

    /*
     * Va acá y no en cada llamador: setLastScan es el único punto por el que
     * pasan los dos modos (uno a uno y por cantidad) al marcar un resultado
     * fallido, así que es el único lugar que necesita disparar el beep.
     *
     * esFallo() es la misma clasificación que usa fondoScan para el tinte:
     * un fallo de escritura real (ERROR) es al menos tan grave como un SKU
     * fuera de la muestra —que ni siquiera es un error, es un resultado
     * esperado del negocio— y el operador suele mirar la pistola, no la
     * pantalla, así que sin sonido ese fallo pasa inadvertido y sigue
     * escaneando como si hubiera quedado guardado.
     */
    if (esFallo(scan.estado)) {
      this.beep.error();
    }
  }

  /*
   * Suelta el aviso al cerrar el TAG: lo que se leyo pertenece al TAG anterior
   * y dejarlo colgado en el siguiente diria algo falso.
   *
   * beep.cancelar() también: un scan fallido agenda el tono para 300ms
   * después (ver BeepService), y sin cancelarlo podía sonar recién al llegar
   * a la pantalla del TAG siguiente si el operador descartaba o finalizaba
   * de inmediato.
   */
  private limpiarAvisoScan(): void {
    clearTimeout(this.lastScanTimeoutId);
    this.lastScan.set(null);
    this.destelloScan.set(null);
    this.beep.cancelar();
  }

  /*
   * Los +/- operan sobre UNA lectura de la lista. Bajar una lectura a 0 la deja
   * en 0 —no la borra— porque sigue siendo constancia de que ese código se leyó.
   *
   * La confirmación de "0 unidades" mira el TOTAL del SKU (suma de sus
   * lecturas), no la lectura suelta: dejar una captura en 0 mientras otras
   * tienen unidades no es una declaración de que el SKU está vacío.
   *
   * Sin alerta de cantidad alta: +1 no es un error de tipeo, y dispararla al
   * cruzar el umbral la volvería ruido en cada clic.
   */
  async adjustLectura(lecturaId: number, delta: number): Promise<void> {
    const lectura = this.lecturasView().find((l) => l.lecturaId === lecturaId);
    if (!lectura) return;

    const siguiente = Math.max(0, lectura.cantidad + delta);
    // Ya está en 0 y se sigue bajando: no hay nada que confirmar ni que escribir.
    if (siguiente === lectura.cantidad) return;

    const movimiento = siguiente - lectura.cantidad;
    const totalSku   = this.totalDelSku(lectura.productoId);
    if (totalSku !== 0 && totalSku + movimiento === 0 &&
        !(await this.preguntar('Confirmar cantidad', `¿Confirmas que ${lectura.sku} tiene 0 unidades?`))) {
      return;
    }

    await this.conteo.adjustLectura(lecturaId, delta);

    // Si el resumen está visible, recargarlo para actualizar el % de avance
    if (this.resumenVisible()) {
      void this.cargarResumen();
    }
  }

  async deleteLectura(lecturaId: number): Promise<void> {
    const lectura = this.lecturasView().find((l) => l.lecturaId === lecturaId);
    if (!lectura) return;
    const alert = await this.alertController.create({
      header:  'Eliminar lectura',
      cssClass: 'hoja-peligro',
      message: `¿Eliminar esta lectura de ${lectura.descripcion} (cantidad ${lectura.cantidad})?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Eliminar', role: 'destructive', handler: async () => {
          await this.conteo.deleteLectura(lecturaId);
          // Si el resumen está visible, recargarlo para actualizar el % de avance
          if (this.resumenVisible()) {
            void this.cargarResumen();
          }
        }},
      ],
    });
    await alert.present();
  }

  /*
   * Reintenta abrir la sesión con los mismos datos con los que se entró. Sirve
   * para fallas transitorias de la base; si el motivo es que no hay ronda
   * abierta —el evento está en el flujo del analista— va a volver a fallar, y
   * para eso está el botón de volver a Inicio al lado.
   */
  async reintentarSesion(): Promise<void> {
    const evento     = this.currentEvent();
    const ubicacionId = this.zonaFacade.ubicacionId();
    const operadorId = this.auth.session()?.operadorId;
    const pdaId      = this.pda.pdaId();
    if (!evento || !ubicacionId || !operadorId || !pdaId) return;

    await this.conteo.init(evento.id, ubicacionId, operadorId, pdaId, this.zonaFacade.ubicacionSincronizadaId());
  }

  volverAInicio(): void {
    // Mismo motivo que en doDescartarTag()/finalizarTag(): un scan fallido
    // pudo agendar un beep para 300ms después, y sin esto podía sonar recién
    // en la pantalla de inicio.
    this.limpiarAvisoScan();
    this.router.navigate(['/home']);
  }

  /*
   * Salida para un TAG abierto por error. Solo se ofrece sin líneas contadas:
   * con productos registrados el camino es finalizar, no descartar.
   *
   * Es imprescindible que exista: noSesionActivaGuard bloquea /home mientras la
   * sesión siga viva, y finalizarTag() exige al menos un producto. Sin esto, el
   * operador que abre el TAG equivocado queda encerrado en esta pantalla.
   *
   * No toca la base: no hay filas que borrar, y la ubicación registrada se
   * reutiliza si vuelve a elegir el mismo TAG.
   */
  async descartarTag(): Promise<void> {
    if (this.itemsView().length > 0) return;

    const alert = await this.alertController.create({
      header:  'Descartar TAG',
      cssClass: 'hoja-peligro',
      message: `Vas a salir del TAG ${this.tagActual()} sin contar nada. No queda registrado.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Descartar', role: 'confirm', handler: () => { this.doDescartarTag(); } },
      ],
    });
    await alert.present();
  }

  private doDescartarTag(): void {
    this.skuPendiente.set(null);
    this.conteo.reset();
    this.limpiarAvisoScan();
    this.zonaFacade.clearTag();
    // Sin esto, volver a elegir el mismo TAG reutiliza el ubicacionId y el
    // atajo de ionViewWillEnter se saltaría el init de la sesión nueva.
    this.sesionInicializada = null;
    this.router.navigate(['/counting-tag']);
  }

  async finalizarTag(): Promise<void> {
    if (this.itemsView().length === 0) return;

    const alert = await this.alertController.create({
      header:  'Finalizar TAG',
      message: `Vas a finalizar el TAG ${this.tagActual()} con ${this.totalItems()} producto(s).`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Finalizar', role: 'confirm', handler: () => { void this.doFinalizarTag(); } },
      ],
    });
    await alert.present();
  }

  // Cierra la sesión en sod_conteo (EN_CURSO → FINALIZADO) y vuelve a TAG+Zona
  // para el siguiente. Intenta sincronizar automáticamente con el WS.
  private async doFinalizarTag(): Promise<void> {
    this.finalizando.set(true);
    // Cerrada esta sesión, volver a entrar a la misma ubicación debe arrancar de cero.
    this.sesionInicializada = null;
    this.skuPendiente.set(null);

    const sesion  = this.conteo.sesion();
    const evento  = this.currentEvent();
    // Se lee antes de finalizar: después el reset lo deja vacío y el aviso de
    // fallo se quedaría sin el código que el operador necesita para reintentar.
    const tag     = this.tagActual();
    const operadorId = this.auth.session()?.operadorId;
    const pdaId      = this.pda.pdaId();

    try {
      await this.conteo.finalizar();

      /*
       * Finalizar un TAG SIEMPRE es un intento de envío. Ya no hay un ajuste para
       * dejarlo pendiente a propósito: que un TAG siga editable depende de que el
       * servidor no lo tenga (ver estado-envio-tag.model.ts), no de un interruptor.
       */
      if (sesion && operadorId && pdaId) {
        try {
          await this.conteoList.load(operadorId, pdaId);
          const resumen = this.conteoList.conteos().find((c) =>
            c.conteoId === sesion.conteoId &&
            c.ubicacionId === sesion.ubicacionId &&
            c.operadorId === operadorId &&
            c.pdaId === pdaId &&
            c.estado === 'FINALIZADO'
          );
          const sincronizado = resumen ? await this.conteoList.sincronizar(resumen) : false;

          if (sincronizado) {
            this.mostrarToast('TAG finalizado y sincronizado.', 'success');
          } else {
            /*
             * El await es el punto de todo el cambio: la navegación de más abajo
             * espera a que el operador toque Aceptar. Antes la toast se mostraba
             * y la app cambiaba de pantalla en el mismo tick, así que el aviso
             * pasaba mientras él ya estaba mirando otra cosa.
             */
            await this.avisoSync.avisarFalloTag(tag, this.conteoList.error(), this.conteoList.motivoFalla());
          }
        } catch (err) {
          await this.avisoSync.avisarFalloTag(
            tag,
            err instanceof Error ? err.message : null,
          );
        }
      }

      this.zonaFacade.reset();
      this.conteo.reset();
    this.limpiarAvisoScan();
      this.router.navigate(['/counting-tag']);
    } finally {
      this.finalizando.set(false);
    }
  }

  private async mostrarToast(message: string, color: 'success' | 'warning'): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 2500,
      color,
      position: 'top',
    });
    await toast.present();
  }
}
