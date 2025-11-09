import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';

export interface SendMessageDto {
  contractId: string;
  message: string;
}

@Injectable()
export class VendorMessageService {
  constructor(private readonly prisma: PrismaService) {}

  async sendMessage(dto: SendMessageDto, userId: string, userName: string) {
    // Get contract with relations
    const contract = await this.prisma.vendor.findUnique({
      where: { id: dto.contractId },
      include: {
        wedding: {
          select: {
            id: true,
            ownerId: true,
          },
        },
        vendorProfile: {
          select: {
            id: true,
            userId: true,
            businessName: true,
          },
        },
      },
    });

    if (!contract) {
      throw new NotFoundException('Contrato não encontrado');
    }

    // Check if user has access to this contract
    const isWeddingOwner = contract.wedding.ownerId === userId;
    const isVendor = contract.vendorProfile?.userId === userId;

    if (!isWeddingOwner && !isVendor) {
      throw new ForbiddenException('Você não tem permissão para enviar mensagens neste contrato');
    }

    // Determine sender role and name
    const senderRole = isVendor ? 'VENDOR' : 'COUPLE';
    const senderName = isVendor ? contract.vendorProfile!.businessName : userName;

    // Create message
    const message = await this.prisma.vendorContractMessage.create({
      data: {
        contractId: dto.contractId,
        senderId: userId,
        senderName,
        senderRole,
        message: dto.message,
      },
    });

    return message;
  }

  async getContractMessages(contractId: string, userId: string) {
    // Get contract to verify access
    const contract = await this.prisma.vendor.findUnique({
      where: { id: contractId },
      include: {
        wedding: {
          select: {
            ownerId: true,
          },
        },
        vendorProfile: {
          select: {
            userId: true,
          },
        },
      },
    });

    if (!contract) {
      throw new NotFoundException('Contrato não encontrado');
    }

    // Check if user has access
    const isWeddingOwner = contract.wedding.ownerId === userId;
    const isVendor = contract.vendorProfile?.userId === userId;

    if (!isWeddingOwner && !isVendor) {
      throw new ForbiddenException('Você não tem permissão para ver mensagens deste contrato');
    }

    // Get messages
    const messages = await this.prisma.vendorContractMessage.findMany({
      where: {
        contractId,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return messages;
  }

  async getUnreadMessagesCount(userId: string) {
    // This is a simplified version - in production, you'd track read/unread status
    // For now, we'll return 0
    return 0;
  }
}

