import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SERVICIOS_ENTITIES } from './servicios.entity';
import { ServiciosService } from './servicios.service';
import { VentaExtensionesService } from './venta-extensiones.service';
import { ServiciosController } from './servicios.controller';

/**
 * Servicios, kits, clientes de mostrador, paquetes de sesiones y saldos.
 * Solo agrega tablas nuevas. VentasModule importa este módulo para usar
 * VentaExtensionesService al cobrar y al cancelar.
 */
@Module({
  imports: [TypeOrmModule.forFeature(SERVICIOS_ENTITIES)],
  controllers: [ServiciosController],
  providers: [ServiciosService, VentaExtensionesService],
  exports: [ServiciosService, VentaExtensionesService],
})
export class ServiciosModule {}
