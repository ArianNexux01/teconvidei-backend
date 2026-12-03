import { ArgumentMetadata, BadRequestException, ValidationPipe } from '@nestjs/common';
import { CreateWeddingDto, UpdateWeddingDto, TogglePublicDto } from '@modules/weddings/application/dtos/wedding.dto';
import { CreateGuestDto, ImportGuestsDto, UpdateGuestDto } from '@modules/guests/application/dtos/guest.dto';
import { ContributeDto } from '@modules/gifts/application/dtos/gift.dto';
import { CreateBudgetItemDto } from '@modules/budget/application/dtos/budget.dto';
import { RsvpDto } from '@modules/invitations/application/dtos/invitation.dto';

// Mesma configuração do main.ts
const pipe = new ValidationPipe({ whitelist: true, transform: true });
const run = (metatype: any, body: unknown) =>
  pipe.transform(body, { type: 'body', metatype } as ArgumentMetadata);

describe('Validação dos DTOs (ValidationPipe como no main.ts)', () => {
  describe('casamento', () => {
    it('aceita o payload que o frontend envia hoje e converte a data', async () => {
      const dto: any = await run(UpdateWeddingDto, {
        coupleName1: 'Maria',
        coupleName2: 'João',
        weddingDate: '2026-06-15T00:00:00.000Z',
        venueName: 'Quinta',
        venueAddress: 'Rua 1',
        ceremonyTime: '16:00',
        receptionTime: '19:00',
        story: 'Nós',
        invitationTemplate: 'floral-elegante',
      });
      expect(dto.weddingDate).toBeInstanceOf(Date);
      expect(dto.venueName).toBe('Quinta');
    });

    it('remove campos perigosos em vez de os gravar (mass assignment)', async () => {
      const dto: any = await run(UpdateWeddingDto, {
        coupleName1: 'Maria',
        ownerId: 'outro-utilizador',
        slug: 'roubado',
        status: 'COMPLETED',
        publicPageEnabled: true,
      });
      expect(dto.ownerId).toBeUndefined();
      expect(dto.slug).toBeUndefined();
      expect(dto.status).toBeUndefined();
      expect(dto.coupleName1).toBe('Maria');
    });

    it('rejeita data inválida e tipos errados', async () => {
      await expect(run(UpdateWeddingDto, { weddingDate: 'ontem' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(run(CreateWeddingDto, { coupleName1: 'A' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(run(TogglePublicDto, { enabled: 'sim' })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('convidados', () => {
    it('exige o nome; o apelido é opcional', async () => {
      await expect(run(CreateGuestDto, { weddingId: 'w1', firstName: 'Ana' })).resolves.toBeDefined();
      await expect(run(CreateGuestDto, { weddingId: 'w1', firstName: '' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(run(CreateGuestDto, { weddingId: 'w1', firstName: 'Ana', lastName: 'S', email: 'nao-e-email' }))
        .rejects.toBeInstanceOf(BadRequestException);
    });

    it('não deixa alterar weddingId nem o token do convite via update', async () => {
      const dto: any = await run(UpdateGuestDto, {
        firstName: 'Ana',
        weddingId: 'outro',
        invitationToken: 'forjado',
        invitationValidatedAt: new Date().toISOString(),
      });
      expect(dto.weddingId).toBeUndefined();
      expect(dto.invitationToken).toBeUndefined();
      expect(dto.invitationValidatedAt).toBeUndefined();
      expect(dto.firstName).toBe('Ana');
    });

    it('importação CSV: valida linhas e limita o tamanho', async () => {
      const ok: any = await run(ImportGuestsDto, { weddingId: 'w1', data: [{ nome: 'Ana', sobrenome: 'S' }] });
      expect(ok.data).toHaveLength(1);
      await expect(run(ImportGuestsDto, { weddingId: 'w1', data: 'não é lista' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(run(ImportGuestsDto, { weddingId: 'w1', data: Array(2001).fill({ nome: 'A', sobrenome: 'B' }) }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('presentes e orçamento', () => {
    it('contribuição: rejeita montantes negativos, zero e absurdos', async () => {
      for (const amount of [-50, 0, 1_000_001, 'dez']) {
        await expect(run(ContributeDto, { invitationToken: 't', amount })).rejects.toBeInstanceOf(BadRequestException);
      }
      await expect(run(ContributeDto, { invitationToken: 't', amount: 25.5 })).resolves.toBeDefined();
    });

    it('contribuição: exige o token do convite', async () => {
      await expect(run(ContributeDto, { amount: 10 })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('orçamento: categoria tem de existir e custo não pode ser negativo', async () => {
      await expect(run(CreateBudgetItemDto, { weddingId: 'w1', category: 'INVENTADA', name: 'x', estimatedCost: 10 }))
        .rejects.toBeInstanceOf(BadRequestException);
      await expect(run(CreateBudgetItemDto, { weddingId: 'w1', category: 'VENUE', name: 'x', estimatedCost: -1 }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('RSVP', () => {
    it('aceita respostas válidas e rejeita estados inventados', async () => {
      await expect(run(RsvpDto, { rsvpStatus: 'ACCEPTED', plusOne: true })).resolves.toBeDefined();
      await expect(run(RsvpDto, { rsvpStatus: 'TALVEZ' })).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
