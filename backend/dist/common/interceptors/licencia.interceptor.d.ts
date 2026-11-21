import { NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { LicenciasService } from '../../modules/licencias/licencias.service';
export declare class LicenciaInterceptor implements NestInterceptor {
    private readonly licencias;
    private readonly logger;
    constructor(licencias: LicenciasService);
    intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<any>>;
}
