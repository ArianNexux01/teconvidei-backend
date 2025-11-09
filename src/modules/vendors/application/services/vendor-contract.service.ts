import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { VendorStatus } from '@prisma/client';

export interface CreateContractDto {
  vendorProfileId: string;
  weddingId: string;
  proposedPrice: number;
  proposedMessage?: string;
}

export interface RespondToContractDto {
  accept: boolean;
  responseMessage?: string;
  finalCost?: number;
}

@Injectable()
export class VendorContractService {
  constructor(private readonly prisma: PrismaService) {}

  async createContract(dto: CreateContractDto, userId: string) {
    // Verify the wedding belongs to the user
    const wedding = await this.prisma.wedding.findFirst({
      where: {
        id: dto.weddingId,
        ownerId: userId,
      },
    });

    if (!wedding) {
      throw new NotFoundException('Casamento não encontrado');
    }

    // Get vendor profile info
    const vendorProfile = await this.prisma.vendorProfile.findUnique({
      where: { id: dto.vendorProfileId },
    });

    if (!vendorProfile) {
      throw new NotFoundException('Perfil de fornecedor não encontrado');
    }

    // Check if contract already exists
    const existingContract = await this.prisma.vendor.findFirst({
      where: {
        weddingId: dto.weddingId,
        vendorProfileId: dto.vendorProfileId,
        status: {
          in: [VendorStatus.PENDING, VendorStatus.ACCEPTED, VendorStatus.BOOKED],
        },
      },
    });

    if (existingContract) {
      throw new BadRequestException('Já existe um contrato ativo com este fornecedor');
    }

    // Create contract
    const contract = await this.prisma.vendor.create({
      data: {
        weddingId: dto.weddingId,
        vendorProfileId: dto.vendorProfileId,
        category: vendorProfile.category,
        name: vendorProfile.businessName,
        contactPerson: vendorProfile.contactPerson,
        email: vendorProfile.email,
        phone: vendorProfile.phone,
        website: vendorProfile.website,
        address: vendorProfile.address,
        city: vendorProfile.city,
        proposedPrice: dto.proposedPrice,
        proposedMessage: dto.proposedMessage,
        status: VendorStatus.PENDING,
      },
      include: {
        wedding: true,
        vendorProfile: true,
      },
    });

    return contract;
  }

  async getVendorContracts(userId: string) {
    // Get vendor profile
    const vendorProfile = await this.prisma.vendorProfile.findUnique({
      where: { userId },
    });

    if (!vendorProfile) {
      throw new NotFoundException('Perfil de fornecedor não encontrado');
    }

    // Get all contracts for this vendor
    const contracts = await this.prisma.vendor.findMany({
      where: {
        vendorProfileId: vendorProfile.id,
      },
      include: {
        wedding: {
          select: {
            id: true,
            coupleName1: true,
            coupleName2: true,
            weddingDate: true,
            ceremonyVenue: true,
            ceremonyAddress: true,
            ceremonyCity: true,
            ceremonyState: true,
            receptionVenue: true,
            receptionAddress: true,
            receptionCity: true,
            receptionState: true,
            dressCode: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return contracts;
  }

  async getWeddingContracts(weddingId: string, userId: string) {
    // Verify the wedding belongs to the user
    const wedding = await this.prisma.wedding.findFirst({
      where: {
        id: weddingId,
        ownerId: userId,
      },
    });

    if (!wedding) {
      throw new NotFoundException('Casamento não encontrado');
    }

    const contracts = await this.prisma.vendor.findMany({
      where: {
        weddingId,
      },
      include: {
        vendorProfile: {
          select: {
            id: true,
            businessName: true,
            contactPerson: true,
            email: true,
            phone: true,
            website: true,
            rating: true,
            reviewCount: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return contracts;
  }

  async respondToContract(contractId: string, dto: RespondToContractDto, userId: string) {
    // Get contract
    const contract = await this.prisma.vendor.findUnique({
      where: { id: contractId },
      include: {
        vendorProfile: {
          include: {
            user: true,
          },
        },
        wedding: true,
      },
    });

    if (!contract) {
      throw new NotFoundException('Contrato não encontrado');
    }

    // Verify this vendor owns the contract
    if (contract.vendorProfile?.userId !== userId) {
      throw new ForbiddenException('Você não tem permissão para responder a este contrato');
    }

    // Update contract
    const updatedContract = await this.prisma.vendor.update({
      where: { id: contractId },
      data: {
        status: dto.accept ? VendorStatus.ACCEPTED : VendorStatus.REJECTED,
        respondedAt: new Date(),
        responseMessage: dto.responseMessage,
        finalCost: dto.accept && dto.finalCost ? dto.finalCost : contract.proposedPrice,
      },
      include: {
        wedding: {
          select: {
            id: true,
            coupleName1: true,
            coupleName2: true,
            weddingDate: true,
          },
        },
        vendorProfile: true,
      },
    });

    return updatedContract;
  }

  async getContractById(contractId: string, userId: string) {
    const contract = await this.prisma.vendor.findUnique({
      where: { id: contractId },
      include: {
        wedding: {
          select: {
            id: true,
            coupleName1: true,
            coupleName2: true,
            weddingDate: true,
            ceremonyTime: true,
            receptionTime: true,
            ceremonyVenue: true,
            ceremonyAddress: true,
            ceremonyCity: true,
            ceremonyState: true,
            ceremonyZip: true,
            receptionVenue: true,
            receptionAddress: true,
            receptionCity: true,
            receptionState: true,
            receptionZip: true,
            dressCode: true,
            ownerId: true,
          },
        },
        vendorProfile: {
          select: {
            id: true,
            userId: true,
            businessName: true,
            contactPerson: true,
            email: true,
            phone: true,
            website: true,
            rating: true,
            reviewCount: true,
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
      throw new ForbiddenException('Você não tem permissão para ver este contrato');
    }

    return contract;
  }
}

