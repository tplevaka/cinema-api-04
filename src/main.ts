import { APP_GUARD, Reflector } from "@nestjs/core";
import { ClassSerializerInterceptor } from "@nestjs/common";
import { AuthController, AuthGuard, RoleGuard } from "./auth";
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Module,
  ValidationPipe,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { database } from "./database";
import { ScheduleModule } from "./showings";
import type { Response, Request } from "express";

@Catch()
class ApiErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const statusCode = error instanceof HttpException ? error.getStatus() : 500;
    if (statusCode === 500) console.error("Internal server error");
    const details =
      error instanceof HttpException
        ? error.getResponse()
        : "Internal server error";
    const message =
      typeof details === "string"
        ? details
        : ((details as { message?: string | string[] }).message ??
          "Request failed");
    context.getResponse<Response>().status(statusCode).json({
      statusCode,
      message,
      path: context.getRequest<Request>().path,
      timestamp: new Date().toISOString(),
    });
  }
}
@Module({
  imports: [ScheduleModule],
  controllers: [AuthController],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RoleGuard },
  ],
})
class AppModule {}

async function start() {
  await database.initialize();
  await database.runMigrations();
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));
  app.useGlobalFilters(new ApiErrorFilter());
  SwaggerModule.setup(
    "docs",
    app,
    SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle("Cinema API")
        .setVersion("4")
        .addBearerAuth()
        .build(),
    ),
  );
  await app.listen(Number(process.env.PORT || 3000), "127.0.0.1");
}
void start();
