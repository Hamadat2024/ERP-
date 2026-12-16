import { Body, Controller, Get, Headers, Inject, Post } from '@nestjs/common';
import {
  type ContactEnquiryInput,
  type DemoRequestInput,
  PublicService,
  type TrialRegistrationInput,
} from './public.service';

@Controller('v1/public')
export class PublicController {
  constructor(@Inject(PublicService) private readonly publicService: PublicService) {}

  @Get('catalogue')
  getCatalogue() {
    return this.publicService.getPublicCatalogue();
  }

  @Post('trials')
  registerTrial(
    @Body() body: TrialRegistrationInput,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    return this.publicService.registerTrial(body, idempotencyKey);
  }

  @Post('demo-requests')
  createDemoRequest(
    @Body() body: DemoRequestInput,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    return this.publicService.createDemoRequest(body, idempotencyKey);
  }

  @Post('contact')
  createContactEnquiry(
    @Body() body: ContactEnquiryInput,
    @Headers('x-idempotency-key') idempotencyKey?: string,
  ) {
    return this.publicService.createContactEnquiry(body, idempotencyKey);
  }
}
