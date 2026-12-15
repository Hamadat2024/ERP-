import { HttpException, HttpStatus } from '@nestjs/common';
import * as crypto from 'crypto';
import { ApiErrorBody, ErrorCode } from '@erp-plus/shared';

export class DomainException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    details?: Record<string, unknown>,
    correlationId: string = crypto.randomUUID(),
  ) {
    const body: ApiErrorBody = {
      code,
      message,
      correlationId,
      ...(details ? { details } : {}),
    };
    super(body, status);
  }
}
