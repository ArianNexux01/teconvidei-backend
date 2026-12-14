import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import { WeddingService } from '@modules/weddings/application/services/wedding.service';
import { GoogleTokenVerifier } from '../../infrastructure/google/google-token.verifier';
import { User, UserRole } from '../../domain/entities/user.entity';
import { Email } from '@shared/kernel/domain/value-objects/email.vo';
import { AdminAlertService } from '@modules/notifications/application/services/admin-alert.service';

describe('AuthService', () => {
  let service: AuthService;
  let userRepository: any;
  let weddingService: any;
  let googleVerifier: any;
  let alerts: { newAccount: jest.Mock; signupError: jest.Mock };

  const wedding = { coupleName1: 'Ana', coupleName2: 'Rui' };

  beforeEach(async () => {
    userRepository = {
      findByEmail: jest.fn().mockResolvedValue(null),
      findByPhone: jest.fn().mockResolvedValue(null),
      findByGoogleId: jest.fn().mockResolvedValue(null),
      findById: jest.fn(),
      save: jest.fn(async (user) => user),
      update: jest.fn(async (user) => user),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    weddingService = { create: jest.fn(), findByUser: jest.fn().mockResolvedValue(null) };
    googleVerifier = { verify: jest.fn() };
    alerts = { newAccount: jest.fn(), signupError: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: USER_REPOSITORY, useValue: userRepository },
        { provide: WeddingService, useValue: weddingService },
        { provide: GoogleTokenVerifier, useValue: googleVerifier },
        { provide: AdminAlertService, useValue: alerts },
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn().mockResolvedValue('mock-token'),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: any = {
                JWT_SECRET: 'test-secret',
                JWT_EXPIRATION: '15m',
                JWT_REFRESH_SECRET: 'test-refresh-secret',
                JWT_REFRESH_EXPIRATION: '7d',
              };
              return config[key];
            }),
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('register', () => {
    it('regista com email', async () => {
      const result = await service.register({ email: 'test@example.com', password: 'password123' });

      expect(result).toHaveProperty('accessToken');
      expect(result.user?.email).toBe('test@example.com');
      expect(result.created).toBe(true);
    });

    it('regista só com telefone e normaliza o número angolano', async () => {
      const result = await service.register({ phone: '923 456 789', password: 'password123' });

      expect(result.user?.phone).toBe('+244923456789');
      expect(result.user?.email).toBeNull();
    });

    it('exige email ou telefone', async () => {
      await expect(service.register({ password: 'password123' })).rejects.toThrow(BadRequestException);
    });

    it('recusa telefone inválido', async () => {
      await expect(service.register({ phone: '123', password: 'password123' })).rejects.toThrow(BadRequestException);
    });

    it('recusa email repetido', async () => {
      userRepository.findByEmail.mockResolvedValue({ id: '1' });
      await expect(service.register({ email: 'test@example.com', password: 'password123' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('recusa telefone repetido', async () => {
      userRepository.findByPhone.mockResolvedValue({ id: '1' });
      await expect(service.register({ phone: '+244923456789', password: 'password123' })).rejects.toThrow(
        ConflictException,
      );
    });

    it('cria o evento configurado junto com a conta', async () => {
      const result = await service.register({ email: 'a@b.co', password: 'password123', wedding });
      expect(weddingService.create).toHaveBeenCalledWith(result.user!.id, wedding);
    });

    it('apaga a conta se o evento falhar', async () => {
      weddingService.create.mockRejectedValue(new Error('falhou'));
      await expect(service.register({ email: 'a@b.co', password: 'password123', wedding })).rejects.toThrow('falhou');
      expect(userRepository.delete).toHaveBeenCalled();
    });

    it('avisa a equipa quando nasce uma conta nova', async () => {
      await service.register({ email: 'a@b.co', password: 'password123', name: 'Ana', wedding });
      expect(alerts.newAccount).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'email', email: 'a@b.co', name: 'Ana', event: wedding }),
      );
      expect(alerts.signupError).not.toHaveBeenCalled();
    });

    it('avisa a equipa de um erro inesperado no registo', async () => {
      weddingService.create.mockRejectedValue(new Error('base de dados em baixo'));
      await expect(service.register({ email: 'a@b.co', password: 'password123', wedding })).rejects.toThrow();
      expect(alerts.signupError).toHaveBeenCalledWith(expect.objectContaining({ method: 'email', email: 'a@b.co' }));
      expect(alerts.newAccount).not.toHaveBeenCalled();
    });

    it('erros normais (conta repetida) não geram alerta', async () => {
      userRepository.findByEmail.mockResolvedValue({ id: 'x' });
      await expect(service.register({ email: 'a@b.co', password: 'password123' })).rejects.toThrow(ConflictException);
      expect(alerts.signupError).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('recusa utilizador inexistente', async () => {
      await expect(service.login({ identifier: 'nonexistent@example.com', password: 'password123' })).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('entra com telefone', async () => {
      const user = User.create({
        email: new Email('x@y.co'),
        password: await bcrypt.hash('password123', 4),
        role: UserRole.COUPLE_ADMIN,
        isActive: true,
      });
      userRepository.findByPhone.mockResolvedValue(user);

      const result = await service.login({ identifier: '+244 923 456 789', password: 'password123' });

      expect(userRepository.findByPhone.mock.calls[0][0].getValue()).toBe('244923456789');
      expect(result).toHaveProperty('accessToken');
    });

    it('aceita o campo antigo "email"', async () => {
      await expect(service.login({ email: 'a@b.co', password: 'x' })).rejects.toThrow(UnauthorizedException);
      expect(userRepository.findByEmail).toHaveBeenCalled();
    });

    it('conta só Google não entra com palavra-passe', async () => {
      userRepository.findByEmail.mockResolvedValue(
        User.create({ email: new Email('g@b.co'), googleId: 'g1', role: UserRole.COUPLE_ADMIN, isActive: true }),
      );
      await expect(service.login({ identifier: 'g@b.co', password: 'x' })).rejects.toThrow(/Google/);
    });
  });

  describe('loginWithGoogle', () => {
    const identity = { googleId: 'g-1', email: 'casal@gmail.com', emailVerified: true, name: 'Ana' };

    beforeEach(() => googleVerifier.verify.mockResolvedValue(identity));

    it('sem conta e sem evento devolve 404 para ir configurar o evento', async () => {
      await expect(service.loginWithGoogle({ credential: 't' })).rejects.toThrow(NotFoundException);
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('sem conta e com evento cria conta e evento', async () => {
      const result = await service.loginWithGoogle({ credential: 't', wedding });

      expect(result.created).toBe(true);
      expect(result.user?.email).toBe('casal@gmail.com');
      expect(weddingService.create).toHaveBeenCalledWith(result.user!.id, wedding);
      expect(alerts.newAccount).toHaveBeenCalledWith(expect.objectContaining({ method: 'google', email: 'casal@gmail.com' }));
    });

    it('Google sem conta e sem evento não gera alertas', async () => {
      await expect(service.loginWithGoogle({ credential: 't' })).rejects.toThrow(NotFoundException);
      expect(alerts.newAccount).not.toHaveBeenCalled();
      expect(alerts.signupError).not.toHaveBeenCalled();
    });

    it('liga o Google a uma conta existente com o mesmo email', async () => {
      const existing = User.create({
        email: new Email('casal@gmail.com'),
        password: 'hash',
        role: UserRole.COUPLE_ADMIN,
        isActive: true,
      });
      userRepository.findByEmail.mockResolvedValue(existing);

      const result = await service.loginWithGoogle({ credential: 't' });

      expect(existing.googleId).toBe('g-1');
      expect(result.created).toBeUndefined();
    });

    it('conta existente sem evento recebe o evento configurado', async () => {
      userRepository.findByGoogleId.mockResolvedValue(
        User.create({ email: new Email('casal@gmail.com'), googleId: 'g-1', role: UserRole.COUPLE_ADMIN, isActive: true }),
      );

      await service.loginWithGoogle({ credential: 't', wedding });

      expect(weddingService.create).toHaveBeenCalled();
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('não liga contas por email não verificado', async () => {
      googleVerifier.verify.mockResolvedValue({ ...identity, emailVerified: false });

      await expect(service.loginWithGoogle({ credential: 't', wedding })).rejects.toThrow(UnauthorizedException);
      expect(userRepository.findByEmail).not.toHaveBeenCalled();
    });
  });
});
