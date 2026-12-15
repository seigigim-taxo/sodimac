import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonButton, IonSpinner, IonTextarea, IonIcon, ModalController, ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { camera, cameraReverse } from 'ionicons/icons';
import { ErrorReportService } from '../../../core/error-report/error-report.service';
import { Filesystem, Directory } from '@capacitor/filesystem';

@Component({
  selector: 'app-error-report-dialog',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    IonButton, IonSpinner, IonTextarea, IonIcon,
  ],
  styles: `
    .captura {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 48px;
      padding: 10px 14px;
      border: 1px solid var(--app-border);
      border-radius: var(--radio-control);
      background: var(--app-surface);
      font-size: 14px;
      color: var(--app-text-secondary);
    }
    .captura.error {
      background: var(--app-error-surface);
      border-color: var(--app-error-border);
      color: var(--app-error-text);
    }
    .captura ion-icon,
    .captura ion-spinner {
      flex: none;
      width: 20px;
      height: 20px;
      font-size: 20px;
    }
  `,
  template: `
    <div class="hoja">
      <span class="asa" aria-hidden="true"></span>
      <h2 class="hoja-titulo">Reportar error</h2>

      <div class="captura error" *ngIf="screenshotError">
        <ion-icon name="camera-reverse"></ion-icon>
        <span>{{ screenshotError }}</span>
      </div>

      <div class="captura" *ngIf="!loading && !screenshotError">
        <ion-icon [name]="screenshotFilename ? 'camera' : 'camera-reverse'"></ion-icon>
        <span>{{ screenshotFilename ? 'Captura adjunta' : 'Sin captura' }}</span>
      </div>

      <div class="captura" *ngIf="loading">
        <ion-spinner name="crescent"></ion-spinner>
        <span>Capturando pantalla...</span>
      </div>

      <div>
        <p class="field-label">Describe qué pasó *</p>
        <ion-textarea
          class="input-base"
          [(ngModel)]="descripcion"
          rows="3"
          aria-label="Describe qué pasó"
          placeholder="¿Qué estabas haciendo? ¿Qué error viste?"
        ></ion-textarea>
      </div>

      <div class="botones">
        <ion-button class="btn-outline" (click)="dismiss()">Cancelar</ion-button>
        <ion-button class="btn-primary" [disabled]="!descripcion.trim() || sending" (click)="send()">
          <ion-spinner name="crescent" slot="start" *ngIf="sending"></ion-spinner>
          {{ sending ? 'Enviando...' : 'Enviar reporte' }}
        </ion-button>
      </div>
    </div>
  `,
})
export class ErrorReportDialogComponent implements OnInit {
  private readonly modalCtrl = inject(ModalController);
  private readonly reportService = inject(ErrorReportService);
  private readonly toastCtrl = inject(ToastController);

  screenshotFilename = '';
  screenshotPreview = '';
  descripcion = '';
  loading = true;
  sending = false;
  screenshotError = '';

  constructor() {
    addIcons({ camera, cameraReverse });
  }

  async ngOnInit() {
    try {
      this.screenshotFilename = await this.reportService.captureScreenshot();

      const file = await Filesystem.readFile({
        path: `error_reports/${this.screenshotFilename}`,
        directory: Directory.Data,
      });
      this.screenshotPreview = `data:image/jpeg;base64,${file.data}`;
    } catch (e: any) {
      this.screenshotError = e?.message || JSON.stringify(e);
      this.screenshotFilename = '';
    }
    this.loading = false;
  }

  async send() {
    this.sending = true;
    const metadata = await this.reportService.gatherMetadata();

    const report = {
      ...metadata,
      descripcion: this.descripcion,
      screenshotPath: this.screenshotFilename,
      tipoReporte: 'MANUAL' as const,
    };

    await this.reportService.saveReport(report);

    const toast = await this.toastCtrl.create({
      message: navigator.onLine
        ? 'Reporte enviado. Gracias.'
        : 'Reporte guardado. Se enviará cuando haya conexión.',
      duration: 3000,
      position: 'bottom',
    });
    await toast.present();

    this.dismiss({ sent: true });
  }

  dismiss(result?: { sent: boolean }) {
    this.modalCtrl.dismiss(result);
  }
}
