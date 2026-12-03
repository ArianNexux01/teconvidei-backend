import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { User, UserRole } from '../../domain/entities/user.entity';
import { Email } from '@shared/kernel/domain/value-objects/email.vo';
import { Phone } from '@shared/kernel/domain/value-objects/phone.vo';

@Injectable()
export class UserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<User | null> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user ? this.toDomain(user) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.getValue() },
    });
    return user ? this.toDomain(user) : null;
  }

  async findByPhone(phone: Phone): Promise<User | null> {
    const user = await this.prisma.user.findUnique({
      where: { phone: phone.getValue() },
    });
    return user ? this.toDomain(user) : null;
  }

  async findByGoogleId(googleId: string): Promise<User | null> {
    const user = await this.prisma.user.findUnique({ where: { googleId } });
    return user ? this.toDomain(user) : null;
  }

  async save(user: User): Promise<User> {
    const created = await this.prisma.user.create({
      data: { id: user.id, ...this.toPersistence(user) },
    });
    return this.toDomain(created);
  }

  async update(user: User): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: this.toPersistence(user),
    });
    return this.toDomain(updated);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.user.delete({ where: { id } });
  }

  private toPersistence(user: User) {
    return {
      email: user.email?.getValue() ?? null,
      phone: user.phone?.getValue() ?? null,
      password: user.password ?? null,
      googleId: user.googleId ?? null,
      name: user.name ?? null,
      role: user.role,
      isActive: user.isActive,
      refreshToken: user.refreshToken ?? null,
    };
  }

  private toDomain(raw: any): User {
    return User.create(
      {
        email: raw.email ? new Email(raw.email) : undefined,
        // Guardado sem o "+": volta a pô-lo para não ser lido como número nacional
        phone: raw.phone ? new Phone(`+${raw.phone}`) : undefined,
        password: raw.password ?? undefined,
        googleId: raw.googleId ?? undefined,
        name: raw.name ?? undefined,
        role: raw.role as UserRole,
        isActive: raw.isActive,
        refreshToken: raw.refreshToken ?? undefined,
      },
      raw.id,
    );
  }
}
