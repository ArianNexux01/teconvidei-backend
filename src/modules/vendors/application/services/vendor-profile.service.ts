import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { VendorCategory, VendorStatus } from '@prisma/client';

export interface CreateVendorProfileDto {
  userId: string;
  category: VendorCategory;
  businessName: string;
  contactPerson: string;
  email: string;
  phone: string;
  website?: string;
  description?: string;
  address?: string;
  city?: string;
  priceRange?: string;
  portfolio?: string[];
  services?: string[];
}

export interface UpdateVendorProfileDto {
  businessName?: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  website?: string;
  description?: string;
  address?: string;
  city?: string;
  priceRange?: string;
  portfolio?: string[];
  services?: string[];
  rating?: number;
}

export interface SearchVendorsDto {
  category?: VendorCategory;
  city?: string;
  priceRange?: string;
  rating?: number;
  query?: string;
}

@Injectable()
export class VendorProfileService {
  constructor(private readonly prisma: PrismaService) {}

  async createProfile(dto: CreateVendorProfileDto) {
    return this.prisma.vendorProfile.create({
      data: {
        userId: dto.userId,
        category: dto.category,
        businessName: dto.businessName,
        contactPerson: dto.contactPerson,
        email: dto.email,
        phone: dto.phone,
        website: dto.website,
        description: dto.description,
        address: dto.address,
        city: dto.city,
        priceRange: dto.priceRange,
        portfolio: dto.portfolio || [],
        services: dto.services || [],
        isActive: true,
        rating: 0,
        reviewCount: 0,
      },
    });
  }

  async getByUserId(userId: string) {
    return this.prisma.vendorProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            email: true,
            createdAt: true,
          },
        },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });
  }

  async getById(id: string) {
    return this.prisma.vendorProfile.findUnique({
      where: { id },
      include: {
        reviews: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async update(id: string, dto: UpdateVendorProfileDto) {
    return this.prisma.vendorProfile.update({
      where: { id },
      data: dto,
    });
  }

  async search(dto: SearchVendorsDto) {
    const where: any = {
      isActive: true,
    };

    if (dto.category) {
      where.category = dto.category;
    }

    if (dto.city) {
      where.city = {
        contains: dto.city,
        mode: 'insensitive',
      };
    }

    if (dto.priceRange) {
      where.priceRange = dto.priceRange;
    }

    if (dto.rating) {
      where.rating = {
        gte: dto.rating,
      };
    }

    if (dto.query) {
      where.OR = [
        {
          businessName: {
            contains: dto.query,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: dto.query,
            mode: 'insensitive',
          },
        },
      ];
    }

    return this.prisma.vendorProfile.findMany({
      where,
      orderBy: [
        { rating: 'desc' },
        { reviewCount: 'desc' },
      ],
      take: 50,
    });
  }

  async getByCategory(category: VendorCategory) {
    return this.prisma.vendorProfile.findMany({
      where: {
        category,
        isActive: true,
      },
      orderBy: [
        { rating: 'desc' },
        { reviewCount: 'desc' },
      ],
    });
  }

  async addReview(vendorProfileId: string, weddingId: string, rating: number, comment?: string) {
    // Create review
    const review = await this.prisma.vendorReview.create({
      data: {
        vendorProfileId,
        weddingId,
        rating,
        comment,
      },
    });

    // Update vendor rating
    const reviews = await this.prisma.vendorReview.findMany({
      where: { vendorProfileId },
    });

    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

    await this.prisma.vendorProfile.update({
      where: { id: vendorProfileId },
      data: {
        rating: Math.round(avgRating * 10) / 10,
        reviewCount: reviews.length,
      },
    });

    return review;
  }

  async contractVendor(weddingId: string, vendorProfileId: string, estimatedCost: number, notes?: string) {
    const vendorProfile = await this.prisma.vendorProfile.findUnique({
      where: { id: vendorProfileId },
    });

    if (!vendorProfile) {
      throw new Error('Vendor profile not found');
    }

    return this.prisma.vendor.create({
      data: {
        weddingId,
        category: vendorProfile.category,
        status: 'CONTACTED',
        name: vendorProfile.businessName,
        contactPerson: vendorProfile.contactPerson,
        email: vendorProfile.email,
        phone: vendorProfile.phone,
        website: vendorProfile.website,
        address: vendorProfile.address,
        city: vendorProfile.city,
        estimatedCost,
        notes,
        vendorProfileId,
      },
    });
  }
}

