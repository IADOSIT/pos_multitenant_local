import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { COMISIONES_ENTITIES } from './comisiones.entity';
import { ComisionesService } from './comisiones.service';
import { ComisionesController } from './comisiones.controller';

@Module({
  imports: [TypeOrmModule.forFeature(COMISIONES_ENTITIES)],
  controllers: [ComisionesController],
  providers: [ComisionesService],
  exports: [ComisionesService],
})
export class ComisionesModule {}
