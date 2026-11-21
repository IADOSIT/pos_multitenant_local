import { Repository, DataSource } from 'typeorm';
import { Tenant } from './tenant.entity';
import { LicenciasService } from '../licencias/licencias.service';
export declare class TenantsService {
    private repo;
    private dataSource;
    private licencias;
    private readonly logger;
    constructor(repo: Repository<Tenant>, dataSource: DataSource, licencias: LicenciasService);
    findAll(): Promise<Tenant[]>;
    findOne(id: number): Promise<Tenant | null>;
    create(data: Partial<Tenant>): Promise<Tenant>;
    update(id: number, data: Partial<Tenant>): Promise<Tenant | null>;
    softDelete(id: number): Promise<{
        deleted: boolean;
    }>;
}
