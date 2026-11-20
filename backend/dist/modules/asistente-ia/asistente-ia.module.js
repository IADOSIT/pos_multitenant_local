"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AsistenteIaModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const asistente_ia_config_entity_1 = require("./asistente-ia-config.entity");
const asistente_ia_service_1 = require("./asistente-ia.service");
const asistente_ia_controller_1 = require("./asistente-ia.controller");
let AsistenteIaModule = class AsistenteIaModule {
};
exports.AsistenteIaModule = AsistenteIaModule;
exports.AsistenteIaModule = AsistenteIaModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([asistente_ia_config_entity_1.AsistenteIaConfig])],
        controllers: [asistente_ia_controller_1.AsistenteIaController],
        providers: [asistente_ia_service_1.AsistenteIaService],
    })
], AsistenteIaModule);
//# sourceMappingURL=asistente-ia.module.js.map