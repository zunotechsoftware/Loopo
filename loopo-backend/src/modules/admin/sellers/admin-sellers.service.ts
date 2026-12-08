import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../../shared/database/prisma.service';
import { AdminSellerQueryDto, CreateAdminSellerDto, UpdateAdminSellerDto } from './dto/admin-seller.dto';
import { KycStatus } from '@prisma/client';

@Injectable()
export class AdminSellersService {
  constructor(private readonly prisma: PrismaService) {}

  async listSellers(query: AdminSellerQueryDto) {
    const { search, verificationStatus, kycStatus, skip, take } = query;
    const where: any = {};

    if (verificationStatus) {
      where.verificationStatus = verificationStatus;
    }

    if (kycStatus) {
      where.kycStatus = kycStatus as KycStatus;
    }

    if (search) {
      where.OR = [
        { displayName: { contains: search, mode: 'insensitive' } },
        { storeName: { contains: search, mode: 'insensitive' } },
        {
          user: {
            OR: [
              { email: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.sellerProfile.findMany({
        where,
        skip,
        take,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              firstName: true,
              lastName: true,
              profileImage: true,
              status: true,
              createdAt: true,
              sellerStatistics: true,
              products: {
                include: {
                  category: true,
                  location: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.sellerProfile.count({ where }),
    ]);

    return { data, total };
  }

  async getSellerById(id: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { id },
      include: {
        user: {
          include: {
            profile: true,
            kycDocuments: true,
            sellerStatistics: true,
            userSubscription: { include: { plan: true } },
          },
        },
      },
    });

    if (!seller) {
      throw new NotFoundException(`Seller profile with ID ${id} not found`);
    }

    return seller;
  }

  async verifySeller(id: string) {
    await this.getSellerById(id);

    return this.prisma.sellerProfile.update({
      where: { id },
      data: {
        verificationStatus: 'VERIFIED',
      },
    });
  }

  async suspendSeller(id: string) {
    await this.getSellerById(id);

    return this.prisma.sellerProfile.update({
      where: { id },
      data: {
        verificationStatus: 'SUSPENDED',
      },
    });
  }

  async approveKyc(id: string) {
    const seller = await this.getSellerById(id);

    const activeKyc = await this.prisma.kycDocument.findFirst({
      where: { userId: seller.userId, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'DRAFT'] } },
      orderBy: { createdAt: 'desc' },
    });

    if (activeKyc) {
      await this.prisma.kycDocument.update({
        where: { id: activeKyc.id },
        data: {
          status: 'APPROVED',
          approvedAt: new Date(),
        },
      });
    }

    return this.prisma.sellerProfile.update({
      where: { id },
      data: {
        kycStatus: 'APPROVED',
        verificationStatus: 'VERIFIED',
        trustScore: {
          increment: 15.0,
        },
      },
    });
  }

  /** "Add Seller" in the admin portal. The button previously had no handler
   * and there was no endpoint behind it. */
  async createSeller(adminId: string, dto: CreateAdminSellerDto) {
    const email = dto.email.trim().toLowerCase();
    const displayName = `${dto.firstName.trim()} ${dto.lastName?.trim() || ''}`.trim();

    let user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' }, deletedAt: null },
      include: { sellerProfile: true },
    });

    if (user?.sellerProfile) {
      throw new ConflictException('This user is already a seller.');
    }

    if (!user) {
      if (!dto.password) {
        throw new BadRequestException('A password is required to create a new seller account.');
      }
      if (dto.phone) {
        const phoneTaken = await this.prisma.user.findUnique({ where: { phone: dto.phone } });
        if (phoneTaken) throw new ConflictException('A user with this phone number already exists.');
      }
      const userRole = await this.prisma.role.findFirst({ where: { name: 'USER', deletedAt: null } });
      user = await this.prisma.user.create({
        data: {
          email,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName?.trim() || null,
          phone: dto.phone || null,
          password: await bcrypt.hash(dto.password, 12),
          status: 'ACTIVE',
          provider: 'LOCAL',
          isEmailVerified: true,
          createdBy: adminId,
          roles: userRole ? { create: { roleId: userRole.id, createdBy: adminId } } : undefined,
        },
        include: { sellerProfile: true },
      });
    }

    const profile = await this.prisma.sellerProfile.create({
      data: {
        userId: user.id,
        displayName: displayName || user.email || 'Seller',
        storeName: dto.storeName?.trim() || null,
        bio: dto.bio?.trim() || null,
      },
    });
    return this.getSellerById(profile.id);
  }

  async updateSeller(id: string, dto: UpdateAdminSellerDto) {
    await this.getSellerById(id);
    return this.prisma.sellerProfile.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined && { displayName: dto.displayName.trim() }),
        ...(dto.storeName !== undefined && { storeName: dto.storeName.trim() || null }),
        ...(dto.bio !== undefined && { bio: dto.bio.trim() || null }),
        ...(dto.verificationStatus !== undefined && { verificationStatus: dto.verificationStatus }),
      },
    });
  }
}
