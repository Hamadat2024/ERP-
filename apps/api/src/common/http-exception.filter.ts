import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * Ensures unexpected internal exceptions never leak raw SQL messages,
 * schema details, or cross-tenant identifiers to HTTP clients (TECH SEC 001).
 */
@Catch()
export class SafeHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      res.status(status).json(body);
      return;
    }

    const correlationId = crypto.randomUUID();
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'INTERNAL_ERROR',
      message: 'An unexpected internal error occurred',
      correlationId,
    });
  }
}
