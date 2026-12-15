import { Component, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { AlertController, MenuController, ModalController, ToastController } from '@ionic/angular/standalone';
import {
  IonApp,
  IonRouterOutlet,
  IonMenu,
  IonMenuToggle,
  IonList,
  IonItem,
  IonLabel,
  IonIcon,
  IonButton,
  IonButtons,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonSpinner,
  IonBadge,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBackOutline, logOutOutline, sunnyOutline, moonOutline, listOutline, homeOutline, cloudUploadOutline, cloudOfflineOutline, statsChartOutline, syncOutline, paperPlaneOutline, saveOutline, cloudDownloadOutline, refreshOutline, calculatorOutline, bugOutline, alertCircleOutline } from 'ionicons/icons';
import { AuthFacade } from './state/auth/auth.facade';
import { SesionTrabajoFacade } from './state/sesion-trabajo/sesion-trabajo.facade';
import { ThemeFacade } from './state/theme/theme.facade';
import { VigenciaDiaService } from './shared/services/vigencia-dia.service';
import { EnviarPendientesFacade } from './state/sincronizacion/enviar-pendientes.facade';
import { ReintentoAutomaticoService } from './shared/services/reintento-automatico.service';
import { RespaldoFacade, TipoRespaldo } from './state/respaldo/respaldo.facade';
import { BotonBuscadorComponent } from './shared/components/boton-buscador/boton-buscador.component';
import { BotonCalculadoraComponent } from './shared/components/boton-calculadora/boton-calculadora.component';
import { CalculadoraService } from './shared/services/calculadora.service';
import { ErrorReportDialogComponent } from './shared/components/error-report-dialog/error-report-dialog.component';
import { ErrorReportService } from './core/error-report/error-report.service';
import { ReportSyncService } from './core/error-report/report-sync.service';
import { formatRutDisplay } from './shared/utils/rut.utils';
import { APP_VERSION } from './core/version';
import { App } from '@capacitor/app';
import { OfertaActualizacionService } from './shared/services/oferta-actualizacion.service';
import { ActualizarMuestraService } from './shared/services/actualizar-muestra.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [
    IonApp,
    IonRouterOutlet,
    IonMenu,
    IonMenuToggle,
    IonList,
    IonItem,
    IonLabel,
    IonIcon,
    IonButton,
    IonButtons,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSpinner,
    IonBadge,
    BotonBuscadorComponent,
    BotonCalculadoraComponent,
  ],
})
export class AppComponent {
  private auth     = inject(AuthFacade);
  private sesionTrabajo = inject(SesionTrabajoFacade);
  private theme    = inject(ThemeFacade);
  private vigenciaDia = inject(VigenciaDiaService);
  private enviarPendientes = inject(EnviarPendientesFacade);
  private reintentoAutomatico = inject(ReintentoAutomaticoService);
  private respaldo = inject(RespaldoFacade);
  private alertController = inject(AlertController);
  private oferta = inject(OfertaActualizacionService);
  private actualizarMuestra = inject(ActualizarMuestraService);
  private calculadora = inject(CalculadoraService);
  private toastController = inject(ToastController);
  private modalCtrl   = inject(ModalController);
  private menuCtrl    = inject(MenuController);
  private router   = inject(Router);
  private location = inject(Location);
  private reportService = inject(ErrorReportService);
  private reportSync = inject(ReportSyncService);

  private static readonly RUTAS_SIN_BUSCADOR = ['/login', '/sync-loading'];

  private rutaActual = signal(this.router.url);

  session          = this.auth.session;
  isDark           = this.theme.isDark;
  isAnalyst        = this.auth.isAnalyst;
  isOperator       = this.auth.isOperator;
  formatRutDisplay = formatRutDisplay;
  enviandoPendientes = this.enviarPendientes.enviando;
  generandoRespaldo = this.respaldo.generando;
  version = APP_VERSION;
  pendingReportsCount = signal(0);

  mostrarBuscador = computed(() =>
    this.session() !== null &&
    this.auth.isOperator() &&
    !AppComponent.RUTAS_SIN_BUSCADOR.some((r) => this.rutaActual().startsWith(r))
  );

  constructor() {
    addIcons({
      arrowBackOutline, logOutOutline, sunnyOutline, moonOutline, listOutline,
      homeOutline, cloudUploadOutline, cloudOfflineOutline, statsChartOutline, syncOutline,
      paperPlaneOutline, saveOutline,
      cloudDownloadOutline, refreshOutline, calculatorOutline, bugOutline, alertCircleOutline,
    });

    this.router.events.subscribe((evento) => {
      if (evento instanceof NavigationEnd) this.rutaActual.set(evento.urlAfterRedirects);
    });

    this.loadPendingCount();

    this.vigenciaDia.iniciar();

    // Reintenta solo los envíos que no salieron (ver ReintentoAutomaticoService).
    this.reintentoAutomatico.iniciar();
  }

  goBack(): void {
    this.location.back();
  }

  goHome(): void {
    this.router.navigate(['/home']);
  }

  goAnalystDashboard(): void {
    this.router.navigate(['/analyst-dashboard']);
  }

  goConteos(): void {
    this.router.navigate(['/tags-resumen']);
  }

  goToReports(): void {
    this.router.navigate(['/error-reports']);
  }

  /*
   * Ítem del menú lateral: abre el mismo diálogo que antes ofrecía el FAB
   * flotante. ion-menu-toggle cierra el menú apenas se toca, pero con
   * animación — si el modal captura la pantalla en ese instante, la captura
   * sale tapada por el menú. Se espera el cierre real y un respiro corto
   * para que el backdrop termine de desaparecer.
   */
  async reportarErrorMenu(): Promise<void> {
    await this.menuCtrl.close();
    await new Promise((resolve) => setTimeout(resolve, 400));
    const modal = await this.modalCtrl.create({
      component: ErrorReportDialogComponent,
    });
    await modal.present();
  }

  async loadPendingCount(): Promise<void> {
    const pending = await this.reportService.getPendingReports();
    this.pendingReportsCount.set(pending.length);
  }

  syncDatos(): void {
    this.router.navigate(['/sync-loading']);
  }

  async enviarPendientesMenu(): Promise<void> {
    if (this.enviarPendientes.enviando()) return;
    /*
     * Además de la cola de sincronización (conteos/validaciones/versiones),
     * se reenvían los reportes de error: retryAll resetea los que agotaron
     * reintentos (ERROR) y procesa todo lo pendiente, si no "Enviar
     * pendientes" los dejaba pegados para siempre.
     */
    const reportes = await this.reportSync.retryAll();
    const resultado = await this.enviarPendientes.enviar();
    const enviados = resultado.enviados + reportes.enviados;
    const conError = resultado.conError + reportes.conError;
    const total = resultado.total + reportes.enviados + reportes.conError;
    const toast = await this.toastController.create({
      message: total === 0
        ? 'No hay envíos pendientes.'
        : `Enviados: ${enviados} | Con error: ${conError}`,
      duration: 3000,
      color: conError > 0 ? 'warning' : 'success',
      position: 'top',
    });
    await toast.present();
  }

  /*
   * Estado para el ítem del menú: mismo criterio que "Actualizar la app" —
   * se deshabilita mientras corre, no se oculta nunca.
   */
  actualizandoMuestra = this.actualizarMuestra.actualizando;

  async actualizarMuestraMenu(): Promise<void> {
    await this.actualizarMuestra.actualizar();
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    /*
     * El estado de trabajo vive en signals de facades singleton: no se va con la
     * sesión. Si no se limpia acá, el operador que entre después hereda evento,
     * TAG e ítems del anterior.
     */
    await this.sesionTrabajo.limpiar();
    this.router.navigate(['/login']);
  }

  async toggleTheme(): Promise<void> {
    await this.theme.toggle();
  }

  abrirCalculadora(): void {
    this.calculadora.abrir();
  }

  /*
   * El menú se cierra solo apenas se toca la opción, así que el aviso de "en
   * curso" va en el propio item mientras dura y el resultado llega por alerta:
   * es lo único que sigue visible con el menú cerrado.
   */
  async respaldarBase(tipo: TipoRespaldo = 'completo'): Promise<void> {
    const resultado = await this.respaldo.generar(tipo);

    if (!resultado) {
      const error = this.respaldo.error();
      if (!error) return; // ya había un respaldo corriendo: no hay nada que avisar
      await this.mostrarAlertaRespaldo('No se pudo respaldar', error);
      return;
    }

    /*
     * Texto plano con saltos de línea, no HTML: Ionic trae innerHTML
     * deshabilitado en las alertas y abrirlo globalmente por un mensaje no se
     * justifica. La clase alerta-respaldo respeta los \n y corta la ruta larga.
     */
    await this.mostrarAlertaRespaldo(
      tipo === 'liviano' ? 'Respaldo liviano guardado' : 'Respaldo guardado',
      `${resultado.archivo}\n${formatearPeso(resultado.bytes)}\n\nQuedó guardado en:\n${resultado.carpeta}`
    );
  }

  /*
   * ACTUALIZACIÓN DE LA APP
   *
   * El flujo entero —confirmación, permiso de Android, reintento al volver de
   * Ajustes— vive en OfertaActualizacionService. Acá quedó solo la entrada del
   * menú, porque hay otra: la franja de Inicio, que ofrece lo mismo cuando la
   * app detecta sola que hay versión nueva.
   */
  buscandoActualizacion    = this.oferta.buscando;
  descargandoActualizacion = this.oferta.descargando;
  porcentajeActualizacion  = this.oferta.porcentaje;

  async buscarActualizacion(): Promise<void> {
    await this.oferta.buscarYResponder();
  }

  private async mostrarAlertaRespaldo(header: string, message: string): Promise<void> {
    const alert = await this.alertController.create({
      header,
      message,
      cssClass: 'alerta-respaldo',
      buttons: ['Entendido'],
    });
    await alert.present();
  }
}

function formatearPeso(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
