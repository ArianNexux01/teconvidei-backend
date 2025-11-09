import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

export interface UploadPhotoDto {
  weddingId: string;
  url: string;
  s3Key: string;
  s3Bucket: string;
  uploadedBy?: string;
  uploadedByEmail?: string;
  caption?: string;
}

@Injectable()
export class GalleryService {
  constructor(private readonly prisma: PrismaService) {}

  async upload(dto: UploadPhotoDto) {
    return this.prisma.photo.create({
      data: {
        weddingId: dto.weddingId,
        url: dto.url,
        s3Key: dto.s3Key,
        s3Bucket: dto.s3Bucket,
        uploadedBy: dto.uploadedBy,
        uploadedByEmail: dto.uploadedByEmail,
        caption: dto.caption,
        status: 'PENDING_APPROVAL',
      },
    });
  }

  async findByWedding(weddingId: string, status?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED') {
    return this.prisma.photo.findMany({
      where: {
        weddingId,
        ...(status && { status }),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approve(id: string) {
    return this.prisma.photo.update({
      where: { id },
      data: { status: 'APPROVED' },
    });
  }

  async reject(id: string) {
    return this.prisma.photo.update({
      where: { id },
      data: { status: 'REJECTED' },
    });
  }

  async delete(id: string) {
    return this.prisma.photo.delete({ where: { id } });
  }
}

