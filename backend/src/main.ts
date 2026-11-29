import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import * as express from 'express';
import { AppModule } from './app.module';
import { LicenciaInterceptor } from './common/interceptors/licencia.interceptor';
import { LicenciasService } from './modules/licencias/licencias.service';

async function bootstrap() {
  // bodyParser: false → registramos nuestros propios con límite ampliado para upload de imágenes
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  // El aviso de WooCommerce se valida con la firma del cuerpo tal cual llegó: solo esa ruta lo guarda.
  const guardarCuerpoCrudo = (req: any, _res: any, buf: Buffer) => {
    const u = String(req.originalUrl || req.url || '');
    if (u.includes('/woocommerce/webhook/') || u.includes('/cobro/webhook/')) req.rawBody = buf;
  };
  app.use(express.json({ limit: '20mb', verify: guardarCuerpoCrudo }));
  app.use(express.urlencoded({ limit: '20mb', extended: true, verify: guardarCuerpoCrudo }));

  // Licencia: interceptor global (corre después de los guards de cada ruta, cuando req.user ya existe).
  // Solo frena escrituras de clientes con licencia obligatoria vencida o suspendida.
  const licService = app.get(LicenciasService);
  app.useGlobalInterceptors(new LicenciaInterceptor(licService));

  // Static assets BEFORE global prefix so /api/uploads works directly
  // uploads PRIMERO (bind mount del repo en VPS / uploads del usuario) — fuente autoritativa
  // uploads-builtin SEGUNDO — fallback si el archivo no existe en uploads
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/api/uploads' });
  app.useStaticAssets(join(process.cwd(), 'uploads-builtin'), { prefix: '/api/uploads' });
  app.setGlobalPrefix('api');

  app.enableCors({
    origin: true,
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  });

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      skipMissingProperties: true,
    }),
  );

  const port = process.env.APP_PORT || 3000;
  const host = process.env.APP_HOST || '0.0.0.0';
  await app.listen(port, host);
  console.log(`🟢 POS-iaDoS Backend corriendo en http://${host}:${port}`);
  console.log(`   iaDoS - iados.mx`);
}
bootstrap();
