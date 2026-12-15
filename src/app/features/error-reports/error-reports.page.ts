import { Component, inject, OnInit } from '@angular/core';
import { IonButton, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline, bugOutline, cameraOutline, checkmarkCircleOutline, refreshOutline, timeOutline, trashOutline,
} from 'ionicons/icons';
import { ErrorReportService } from '../../core/error-report/error-report.service';
import { ReportSyncService } from '../../core/error-report/report-sync.service';
import { SqliteConnectionService } from '../../core/database/sqlite-connection.service';
import { SODIMAC_DB_NAME } from '../../core/database/sodimac.schema';
import { ErrorReportRecord } from '../../domain/error-report/models/error-report.model';
import { BarraSuperiorComponent } from '../../shared/components/barra-superior/barra-superior.component';
import { SombraFinalDirective } from '../../shared/directives/sombra-final.directive';

@Component({
  selector: 'app-error-reports',
  standalone: true,
  imports: [
    IonButton, IonContent, IonHeader, IonIcon, IonRefresher, IonRefresherContent,
    BarraSuperiorComponent, SombraFinalDirective,
  ],
  template: `
    <ion-header>
      <app-barra-superior titulo="Mis reportes" volver="/home"></app-barra-superior>
    </ion-header>

    <ion-content appSombraFinal>
      <ion-refresher slot="fixed" (ionRefresh)="refresh($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      <div class="page-inner escalonado">
        @for (report of reports; track report.id) {
        <div class="card">
          <div class="flex items-start justify-between gap-3">
            <p class="titulo-tarjeta crece">
              {{ report.descripcion.slice(0, 60) }}{{ report.descripcion.length > 60 ? '...' : '' }}
            </p>
            <span class="badge" [class.badge-success]="report.estado === 'ENVIADO'"
              [class.badge-error]="report.estado === 'ERROR'"
              [class.badge-warning]="report.estado !== 'ENVIADO' && report.estado !== 'ERROR'">
              <ion-icon [name]="report.estado === 'ENVIADO' ? 'checkmark-circle-outline' : report.estado === 'ERROR' ? 'alert-circle-outline' : 'time-outline'"></ion-icon>
              <span>{{ report.estado }}</span>
            </span>
          </div>

          <p class="mini tenue mt-1">{{ formatDate(report.fechaCreacion) }} · {{ report.pantallaActual }}</p>
          @if (report.screenshotPath || report.intentos > 0) {
          <p class="mini tenue flex items-center gap-1">
            @if (report.screenshotPath) {
            <ion-icon name="camera-outline" aria-hidden="true"></ion-icon>
            <span>Captura adjunta</span>
            }
            @if (report.intentos > 0) {
            <span>{{ report.screenshotPath ? '· ' : '' }}Intentos: {{ report.intentos > 3 ? 3 : report.intentos }}/3</span>
            }
          </p>
          }

          <div class="botones mt-3">
            @if (report.estado !== 'ENVIADO') {
            <ion-button class="btn-suave" (click)="retry(report)">
              <ion-icon slot="start" name="refresh-outline"></ion-icon>
              Reintentar
            </ion-button>
            }
            <ion-button class="btn-peligro-suave" (click)="deleteReport(report)">
              <ion-icon slot="start" name="trash-outline"></ion-icon>
              Eliminar
            </ion-button>
          </div>
        </div>
        } @empty {
        <div class="vacio-estado">
          <div class="redondo"><ion-icon name="bug-outline"></ion-icon></div>
          <b>No hay reportes registrados.</b>
        </div>
        }
      </div>
    </ion-content>
  `,
})
export class ErrorReportsPage implements OnInit {
  private readonly reportService = inject(ErrorReportService);
  private readonly syncService = inject(ReportSyncService);
  private readonly sqlite = inject(SqliteConnectionService);

  reports: ErrorReportRecord[] = [];

  constructor() {
    addIcons({ alertCircleOutline, bugOutline, cameraOutline, checkmarkCircleOutline, refreshOutline, timeOutline, trashOutline });
  }

  async ngOnInit() {
    await this.loadReports();
  }

  async loadReports() {
    this.reports = await this.reportService.getAllReports();
  }

  async refresh(event: any) {
    await this.loadReports();
    event.target.complete();
  }

  async retry(report: ErrorReportRecord) {
    await this.syncService.retryOne(report.id!);
    await this.loadReports();
  }

  async deleteReport(report: ErrorReportRecord) {
    await this.reportService.deleteScreenshot(report.screenshotPath);
    const db = await this.sqlite.getConnection(SODIMAC_DB_NAME);
    await db.run(`DELETE FROM sod_error_report WHERE id = ?`, [report.id]);
    await this.loadReports();
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const day = String(d.getDate()).padStart(2, '0');
    return `${day}-${months[d.getMonth()]}-${d.getFullYear()}`;
  }
}
