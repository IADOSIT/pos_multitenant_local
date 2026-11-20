import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AsistenteIaConfig } from './asistente-ia-config.entity';
import { AsistenteIaService } from './asistente-ia.service';
import { AsistenteIaController } from './asistente-ia.controller';

/**
 * Asistente de negocio. Solo agrega la tabla `asistente_ia_config`; consulta
 * ventas, productos, cajas y pedidos en modo lectura.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AsistenteIaConfig])],
  controllers: [AsistenteIaController],
  providers: [AsistenteIaService],
})
export class AsistenteIaModule {}
