import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { AccessService } from '@shared/infrastructure/access/access.service';
import { EntitlementsService } from '@modules/billing/application/services/entitlements.service';
import { CurrentUserData } from '@modules/auth/infrastructure/decorators/current-user.decorator';
import { INVITE_CODE_LENGTH, normalizeInviteCode } from '@shared/utils/invite-code';
import { MediaStorageService } from './media-storage.service';

export const MAX_FILES_PER_UPLOAD = 10;

export interface UploadedImage {
  buffer: Buffer;
  originalname?: string;
}

const PUBLIC_PHOTO_SELECT = {
  id: true,
  url: true,
  thumbnailUrl: true,
  caption: true,
  uploadedBy: true,
  createdAt: true,
} as const;

@Injectable()
export class GalleryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly entitlements: EntitlementsService,
    private readonly media: MediaStorageService,
  ) {}

  /**
   * Fotos enviadas por um convidado através da página pública do evento. Quem envia prova que é
   * convidado com o código curto do convite; o casamento vem do endereço da página, nunca do corpo.
   * Devolve quantas fotos entraram e quantas ficam a aguardar aprovação.
   */
  async uploadForGuest(slug: string, rawCode: string, files: UploadedImage[], caption?: string) {
    if (!files || files.length === 0) throw new BadRequestException('Escolha pelo menos uma foto.');
    if (files.length > MAX_FILES_PER_UPLOAD) {
      throw new BadRequestException(`Envie até ${MAX_FILES_PER_UPLOAD} fotos de cada vez.`);
    }

    const wedding = await this.prisma.wedding.findUnique({
      where: { slug },
      select: { id: true, publicPageEnabled: true, galleryUploadsOpen: true, galleryAutoApprove: true },
    });
    if (!wedding || !wedding.publicPageEnabled) throw new NotFoundException('Evento não encontrado');
    if (!wedding.galleryUploadsOpen) {
      throw new ForbiddenException('O envio de fotos está fechado neste evento.');
    }

    const code = normalizeInviteCode(rawCode);
    const guest =
      code.length === INVITE_CODE_LENGTH
        ? await this.prisma.guest.findUnique({
            where: { weddingId_inviteCode: { weddingId: wedding.id, inviteCode: code } },
            select: { firstName: true, lastName: true, email: true },
          })
        : null;
    // Mesma resposta para código errado e código de outro evento: não revela nada
    if (!guest) throw new ForbiddenException('Código do convite inválido.');

    const status = wedding.galleryAutoApprove ? 'APPROVED' : 'PENDING_APPROVAL';
    const created: string[] = [];

    for (const file of files) {
      // Cada foto conta para o limite do plano; se o limite chegar a meio, as anteriores ficam
      await this.entitlements.assertCanAddPhoto(wedding.id);
      const stored = await this.media.saveImage(wedding.id, file.buffer);
      try {
        const photo = await this.prisma.photo.create({
          data: {
            weddingId: wedding.id,
            url: stored.url,
            thumbnailUrl: stored.thumbnailUrl,
            s3Key: stored.key,
            s3Bucket: 'local',
            fileSize: stored.size,
            mimeType: 'image/jpeg',
            uploadedBy: `${guest.firstName} ${guest.lastName}`.trim(),
            uploadedByEmail: guest.email,
            caption: caption?.trim() || null,
            status,
          },
          select: { id: true },
        });
        created.push(photo.id);
      } catch (error) {
        await this.media.remove(stored.key, stored.thumbKey);
        throw error;
      }
    }

    return {
      uploaded: created.length,
      pendingApproval: status === 'PENDING_APPROVAL' ? created.length : 0,
    };
  }

  /** Fotos aprovadas de um evento, mais recentes primeiro. */
  async listApproved(weddingId: string, skip = 0, take = 48) {
    const [photos, total] = await Promise.all([
      this.prisma.photo.findMany({
        where: { weddingId, status: 'APPROVED' },
        select: PUBLIC_PHOTO_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.photo.count({ where: { weddingId, status: 'APPROVED' } }),
    ]);
    return { photos, total };
  }

  async findByWedding(
    user: CurrentUserData,
    weddingId: string,
    status?: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED',
  ) {
    await this.access.assertWeddingAccess(user, weddingId);

    return this.prisma.photo.findMany({
      where: {
        weddingId,
        ...(status && { status }),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approve(user: CurrentUserData, id: string) {
    await this.access.assertPhotoAccess(user, id);

    return this.prisma.photo.update({
      where: { id },
      data: { status: 'APPROVED' },
    });
  }

  async reject(user: CurrentUserData, id: string) {
    await this.access.assertPhotoAccess(user, id);

    return this.prisma.photo.update({
      where: { id },
      data: { status: 'REJECTED' },
    });
  }

  /** Aprova de uma vez todas as fotos pendentes do casamento. */
  async approveAllPending(user: CurrentUserData, weddingId: string) {
    await this.access.assertWeddingAccess(user, weddingId);
    const result = await this.prisma.photo.updateMany({
      where: { weddingId, status: 'PENDING_APPROVAL' },
      data: { status: 'APPROVED' },
    });
    return { approved: result.count };
  }

  async delete(user: CurrentUserData, id: string) {
    await this.access.assertPhotoAccess(user, id);
    const photo = await this.prisma.photo.delete({ where: { id } });
    // Os ficheiros saem do disco com o registo (as fotos antigas, só com URL, não têm ficheiro local)
    if (photo.s3Bucket === 'local') await this.media.remove(photo.s3Key, this.media.thumbKeyFor(photo.s3Key));
    return photo;
  }
}
