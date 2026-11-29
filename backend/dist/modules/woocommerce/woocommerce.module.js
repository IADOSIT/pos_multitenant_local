"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WoocommerceModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const ventas_module_1 = require("../ventas/ventas.module");
const woocommerce_entity_1 = require("./woocommerce.entity");
const woocommerce_service_1 = require("./woocommerce.service");
const woocommerce_controller_1 = require("./woocommerce.controller");
let WoocommerceModule = class WoocommerceModule {
};
exports.WoocommerceModule = WoocommerceModule;
exports.WoocommerceModule = WoocommerceModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature(woocommerce_entity_1.WOOCOMMERCE_ENTITIES), ventas_module_1.VentasModule],
        controllers: [woocommerce_controller_1.WoocommerceController, woocommerce_controller_1.WoocommerceWebhookController],
        providers: [woocommerce_service_1.WoocommerceService],
    })
], WoocommerceModule);
//# sourceMappingURL=woocommerce.module.js.map