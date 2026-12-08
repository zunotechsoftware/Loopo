import { Controller, Get, Post, Put, Body, UseGuards, Request, UseInterceptors, UploadedFile, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { KycService } from '../services/kyc.service';
import { CreateKycDto, UpdateKycDto } from '../dto/kyc.dto';
import { KycUploadUrlDto } from '../dto/kyc-upload-url.dto';
import { JwtAuthGuard } from '../../../shared/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/common/guards/roles.guard';
import { PermissionsGuard } from '../../../shared/common/guards/permissions.guard';
import { Roles } from '../../../shared/common/decorators/roles.decorator';

@ApiTags('KYC')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Controller('kyc')
export class KycController {
  constructor(private readonly kycService: KycService) {}

  @Get('me')
  @Roles('SUPER_ADMIN', 'ADMIN', 'USER')
  @ApiOperation({ summary: 'Get current user\'s KYC application details' })
  @ApiResponse({ status: 200, description: 'KYC application details retrieved successfully.' })
  @ApiResponse({ status: 404, description: 'No KYC submission found.' })
  async getMyKyc(@Request() req: any) {
    const kyc = await this.kycService.getMyKyc(req.user.id);
    return { message: 'KYC status retrieved successfully', data: kyc };
  }

  @Post('upload-url')
  @Roles('SUPER_ADMIN', 'ADMIN', 'USER')
  @ApiOperation({ summary: 'Request a signed S3 upload URL for a KYC document image (front/back/selfie)' })
  @ApiResponse({ status: 201, description: 'Signed upload URL generated successfully.' })
  async getUploadUrl(@Body() dto: KycUploadUrlDto, @Request() req: any) {
    const data = await this.kycService.getUploadUrl(req.user.id, dto);
    return { message: 'Upload URL generated successfully', data };
  }

  /** Uploads a KYC image through the API (multipart field `file`, plus
   * `slot`). The website used to PUT straight to the S3 presigned URL from
   * the browser, which fails with "Failed to fetch" whenever the bucket has
   * no CORS rule for the site's origin or the storage host isn't reachable
   * from the user's browser. Going through the backend avoids both. */
  @Post('upload')
  @Roles('SUPER_ADMIN', 'ADMIN', 'USER')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a KYC document image (front/back/selfie) via the API' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadDocument(@UploadedFile() file: any, @Body('slot') slot: string, @Request() req: any) {
    if (!file) throw new BadRequestException('No file was uploaded');
    if (!['FRONT', 'BACK', 'SELFIE'].includes(slot)) {
      throw new BadRequestException('slot must be FRONT, BACK or SELFIE');
    }
    const data = await this.kycService.uploadDocument(req.user.id, slot as any, file);
    return { message: 'Document uploaded successfully', data };
  }

  @Post()
  @Roles('SUPER_ADMIN', 'ADMIN', 'USER')
  @ApiOperation({ summary: 'Submit KYC application (Draft or Submitted)' })
  @ApiResponse({ status: 201, description: 'KYC application created successfully.' })
  @ApiResponse({ status: 400, description: 'Active application already exists.' })
  async submitKyc(@Body() dto: CreateKycDto, @Request() req: any) {
    const kyc = await this.kycService.submitKyc(req.user.id, dto);
    return { message: 'KYC application submitted successfully', data: kyc };
  }

  @Put()
  @Roles('SUPER_ADMIN', 'ADMIN', 'USER')
  @ApiOperation({ summary: 'Update a draft or rejected KYC application' })
  @ApiResponse({ status: 200, description: 'KYC application updated successfully.' })
  @ApiResponse({ status: 400, description: 'Application cannot be edited in current state.' })
  async updateKyc(@Body() dto: UpdateKycDto, @Request() req: any) {
    const kyc = await this.kycService.updateKyc(req.user.id, dto);
    return { message: 'KYC application updated successfully', data: kyc };
  }
}
