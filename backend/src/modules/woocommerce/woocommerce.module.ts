import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { VentasModule } from '../ventas/ventas.module';
import { WOOCOMMERCE_ENTITIES } from './woocommerce.entity';
import { WoocommerceService } from './woocommerce.service';
import { WoocommerceController, WoocommerceWebhookController } from './woocommerce.controller';

@Module({
  imports: [TypeOrmModule.forFeature(WOOCOMMERCE_ENTITIES), VentasModule],
  controllers: [WoocommerceController, WoocommerceWebhookController],
  providers: [WoocommerceService],
})
export class WoocommerceModule {}
