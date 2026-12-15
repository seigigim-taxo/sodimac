import { Injectable, inject } from '@angular/core';
import { RESPALDO_REPOSITORY_TOKEN } from '../../domain/respaldo/repositories/respaldo.repository';
import { RespaldoCreado, TipoRespaldo } from '../../domain/respaldo/models/respaldo-creado.model';

@Injectable({ providedIn: 'root' })
export class RespaldarBaseUseCase {
  private respaldoRepo = inject(RESPALDO_REPOSITORY_TOKEN);

  execute(tipo: TipoRespaldo = 'completo'): Promise<RespaldoCreado> {
    return this.respaldoRepo.respaldarBaseLocal(tipo);
  }
}
