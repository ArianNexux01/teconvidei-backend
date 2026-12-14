import {
  BadRequestException,
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { IUserRepository, USER_REPOSITORY } from '../../domain/repositories/user.repository.interface';
import { User, UserRole } from '../../domain/entities/user.entity';
import { Email } from '@shared/kernel/domain/value-objects/email.vo';
import { Phone } from '@shared/kernel/domain/value-objects/phone.vo';
import { WeddingService } from '@modules/weddings/application/services/wedding.service';
import { CreateWeddingDto } from '@modules/weddings/application/dtos/wedding.dto';
import { GoogleTokenVerifier } from '../../infrastructure/google/google-token.verifier';
import { RegisterDto } from '../dtos/register.dto';
import { LoginDto } from '../dtos/login.dto';
import { GoogleAuthDto } from '../dtos/google-auth.dto';
import { AdminAlertService } from '@modules/notifications/application/services/admin-alert.service';

export interface AuthUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  role: UserRole;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  user?: AuthUser;
  /** Verdadeiro quando o pedido criou uma conta nova. */
  created?: boolean;
}

export interface JwtPayload {
  sub: string;
  email?: string;
  phone?: string;
  role: UserRole;
}

/** Código devolvido quando alguém entra com Google sem ter conta (o frontend leva-o à criação do evento). */
export const GOOGLE_ACCOUNT_NOT_FOUND = 'GOOGLE_ACCOUNT_NOT_FOUND';

@Injectable()
export class AuthService {
  constructor(
    @Inject(USER_REPOSITORY)
    private readonly userRepository: IUserRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly weddingService: WeddingService,
    private readonly googleVerifier: GoogleTokenVerifier,
    private readonly alerts: AdminAlertService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthTokens> {
    try {
      const result = await this.registerAccount(dto);
      this.alerts.newAccount({
        method: 'email',
        name: result.user?.name,
        email: result.user?.email,
        phone: result.user?.phone,
        role: result.user?.role ?? UserRole.COUPLE_ADMIN,
        event: dto.wedding,
      });
      return result;
    } catch (error) {
      this.alertUnexpected('email', error, dto.email, dto.phone);
      throw error;
    }
  }

  private async registerAccount(dto: RegisterDto): Promise<AuthTokens> {
    const email = dto.email ? this.parseEmail(dto.email) : undefined;
    const phone = dto.phone ? this.parsePhone(dto.phone) : undefined;
    if (!email && !phone) {
      throw new BadRequestException('Indique um email ou um número de telefone.');
    }

    if (email && (await this.userRepository.findByEmail(email))) {
      throw new ConflictException('Já existe uma conta com este email.');
    }
    if (phone && (await this.userRepository.findByPhone(phone))) {
      throw new ConflictException('Já existe uma conta com este número de telefone.');
    }

    const user = User.create({
      email,
      phone,
      password: await bcrypt.hash(dto.password, 10),
      name: dto.name?.trim() || undefined,
      role: (dto.role as UserRole) || UserRole.COUPLE_ADMIN,
      isActive: true,
    });

    const savedUser = await this.saveNewUser(user);
    await this.createWeddingOrRollback(savedUser, dto.wedding);

    return { ...(await this.generateTokens(savedUser)), created: true };
  }

  async login(dto: LoginDto): Promise<AuthTokens> {
    const identifier = (dto.identifier ?? dto.email ?? '').trim();
    const user = await this.findByIdentifier(identifier);

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    if (!user.password) {
      throw new UnauthorizedException('Esta conta foi criada com Google. Use o botão "Continuar com Google".');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    return this.generateTokens(user);
  }

  /**
   * Entrar ou registar com Google.
   * Conta existente (pelo id Google ou pelo email verificado): entra, e cria o evento se vier um e ainda não houver.
   * Conta nova: só é criada quando traz o evento configurado; sem ele devolve 404 com GOOGLE_ACCOUNT_NOT_FOUND.
   */
  async loginWithGoogle(dto: GoogleAuthDto): Promise<AuthTokens> {
    try {
      const result = await this.googleSignIn(dto);
      if (result.created) {
        this.alerts.newAccount({
          method: 'google',
          name: result.user?.name,
          email: result.user?.email,
          phone: result.user?.phone,
          role: result.user?.role ?? UserRole.COUPLE_ADMIN,
          event: dto.wedding,
        });
      }
      return result;
    } catch (error) {
      // Só interessa quando a conta ia ser criada (veio o evento); entradas falhadas não são registos
      if (dto.wedding) this.alertUnexpected('google', error);
      throw error;
    }
  }

  private async googleSignIn(dto: GoogleAuthDto): Promise<AuthTokens> {
    const identity = await this.googleVerifier.verify(dto.credential);

    let user = await this.userRepository.findByGoogleId(identity.googleId);

    if (!user && identity.emailVerified) {
      const byEmail = await this.userRepository.findByEmail(new Email(identity.email));
      if (byEmail) {
        byEmail.linkGoogle(identity.googleId, identity.name);
        user = await this.userRepository.update(byEmail);
      }
    }

    if (user) {
      if (!user.isActive) throw new UnauthorizedException('Esta conta está desativada.');
      if (dto.wedding && user.role === UserRole.COUPLE_ADMIN) {
        const existing = await this.weddingService.findByUser(user.id);
        if (!existing) await this.weddingService.create(user.id, dto.wedding);
      }
      return this.generateTokens(user);
    }

    if (!dto.wedding) {
      throw new NotFoundException({
        code: GOOGLE_ACCOUNT_NOT_FOUND,
        message: 'Ainda não tem conta. Configure o seu evento e crie a conta no fim.',
      });
    }

    if (!identity.emailVerified) {
      throw new UnauthorizedException('O email desta conta Google não está verificado.');
    }

    const newUser = await this.saveNewUser(
      User.create({
        email: new Email(identity.email),
        googleId: identity.googleId,
        name: identity.name,
        role: UserRole.COUPLE_ADMIN,
        isActive: true,
      }),
    );
    await this.createWeddingOrRollback(newUser, dto.wedding);

    return { ...(await this.generateTokens(newUser)), created: true };
  }

  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
      });

      const user = await this.userRepository.findById(payload.sub);
      if (!user || user.refreshToken !== refreshToken) {
        throw new UnauthorizedException('Token inválido');
      }

      return this.generateTokens(user);
    } catch {
      throw new UnauthorizedException('Token inválido');
    }
  }

  async getProfile(userId: string) {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new UnauthorizedException('Usuário não encontrado');
    }

    return {
      ...this.toAuthUser(user),
      isActive: user.isActive,
      hasPassword: !!user.password,
      hasGoogle: !!user.googleId,
    };
  }

  async logout(userId: string): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (user) {
      user.setRefreshToken(null);
      await this.userRepository.update(user);
    }
  }

  private async findByIdentifier(identifier: string): Promise<User | null> {
    if (!identifier) return null;
    if (identifier.includes('@')) {
      try {
        return await this.userRepository.findByEmail(new Email(identifier));
      } catch {
        return null;
      }
    }
    const phone = Phone.normalize(identifier);
    return phone ? this.userRepository.findByPhone(new Phone(`+${phone}`)) : null;
  }

  private parseEmail(raw: string): Email {
    try {
      return new Email(raw);
    } catch {
      throw new BadRequestException('O email não é válido.');
    }
  }

  private parsePhone(raw: string): Phone {
    try {
      return new Phone(raw);
    } catch {
      throw new BadRequestException('O número de telefone não é válido. Use, por exemplo, 923 456 789 ou +244 923 456 789.');
    }
  }

  /**
   * Avisa a equipa de erros inesperados no registo. Respostas 4xx (dados inválidos, conta que já
   * existe, token Google recusado) são normais e não geram alerta.
   */
  private alertUnexpected(method: 'email' | 'google', error: unknown, email?: string, phone?: string) {
    if (error instanceof HttpException && error.getStatus() < 500) return;
    this.alerts.signupError({ method, email, phone, error });
  }

  /** Duas inscrições em simultâneo com o mesmo contacto: a segunda recebe 409 em vez de 500. */
  private async saveNewUser(user: User): Promise<User> {
    try {
      return await this.userRepository.save(user);
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Já existe uma conta com estes dados.');
      throw error;
    }
  }

  /** A conta e o evento nascem juntos: se o evento falhar, a conta é apagada para se poder tentar de novo. */
  private async createWeddingOrRollback(user: User, wedding?: CreateWeddingDto): Promise<void> {
    if (!wedding || user.role !== UserRole.COUPLE_ADMIN) return;
    try {
      await this.weddingService.create(user.id, wedding);
    } catch (error) {
      await this.userRepository.delete(user.id).catch(() => undefined);
      throw error;
    }
  }

  private toAuthUser(user: User): AuthUser {
    return {
      id: user.id,
      email: user.email?.getValue() ?? null,
      phone: user.phone ? user.phone.toString() : null,
      name: user.name ?? null,
      role: user.role,
    };
  }

  private async generateTokens(user: User): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email?.getValue(),
      phone: user.phone?.toString(),
      role: user.role,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('JWT_SECRET'),
        expiresIn: this.configService.get('JWT_EXPIRATION'),
      }),
      this.jwtService.signAsync(payload, {
        secret: this.configService.get('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get('JWT_REFRESH_EXPIRATION'),
      }),
    ]);

    user.setRefreshToken(refreshToken);
    await this.userRepository.update(user);

    return {
      accessToken,
      refreshToken,
      user: this.toAuthUser(user),
    };
  }
}
