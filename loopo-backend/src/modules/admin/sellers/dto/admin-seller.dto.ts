import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsInt, Min, MinLength, MaxLength, IsEmail, Matches, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class AdminSellerQueryDto {
  @ApiPropertyOptional({ description: 'Search term for seller name, store name, or email' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Filter by verification status', example: 'PENDING' })
  @IsOptional()
  @IsString()
  verificationStatus?: string;

  @ApiPropertyOptional({ description: 'Filter by KYC status', example: 'APPROVED' })
  @IsOptional()
  @IsString()
  kycStatus?: string;

  @ApiPropertyOptional({ description: 'Skip counts for pagination', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  skip?: number = 0;

  @ApiPropertyOptional({ description: 'Take counts for pagination', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  take?: number = 20;
}

/** POST /admin/sellers. If `email` belongs to an existing account, that
 * account is made a seller (password is ignored); otherwise a new account
 * is created with the USER role. */
export class CreateAdminSellerDto {
  @ApiPropertyOptional({ example: 'Ravi' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  firstName: string;

  @ApiPropertyOptional({ example: 'Kumar' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  lastName?: string;

  @ApiPropertyOptional({ example: 'ravi@example.com' })
  @IsEmail({}, { message: 'Enter a valid email address' })
  email: string;

  @ApiPropertyOptional({ example: '+919876543210' })
  @IsOptional()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Phone must be 10-15 digits, optionally starting with +' })
  phone?: string;

  @ApiPropertyOptional({ description: 'Required when creating a new account' })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password?: string;

  @ApiPropertyOptional({ example: 'Ravi Electronics' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  storeName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;
}

export class UpdateAdminSellerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  displayName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  storeName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional({ enum: ['PENDING', 'VERIFIED', 'SUSPENDED'] })
  @IsOptional()
  @IsIn(['PENDING', 'VERIFIED', 'SUSPENDED'])
  verificationStatus?: string;
}
