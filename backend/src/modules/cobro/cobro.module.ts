import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ENTIDADES_COBRO } from './cobro.entity';
import { CobroController, CobroWebhookController } from './cobro.controller';
import { CobroService } from './cobro.service';

/** Cobro de suscripción en línea (Stripe + CFDI Express + avisos). Nace apagado. */
@Module({
  imports: [TypeOrmModule.forFeature(ENTIDADES_COBRO)],
  controllers: [CobroController, CobroWebhookController],
  providers: [CobroService],
})
export class CobroModule {}
