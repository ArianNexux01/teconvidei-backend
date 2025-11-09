import { Injectable } from '@nestjs/common';
import { PrismaService } from '@shared/infrastructure/database/prisma.service';
import { IUserRepository } from '../../domain/repositories/user.repository.interface';
import { User, UserRole } from '../../domain/entities/user.entity';
import { Email } from '@shared/kernel/domain/value-objects/email.vo';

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

  async save(user: User): Promise<User> {
    const created = await this.prisma.user.create({
      data: {
        id: user.id,
        email: user.email.getValue(),
        password: user.password,
        role: user.role,
        isActive: user.isActive,
        refreshToken: user.refreshToken,
      },
    });
    return this.toDomain(created);
  }

  async update(user: User): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        email: user.email.getValue(),
        password: user.password,
        role: user.role,
        isActive: user.isActive,
        refreshToken: user.refreshToken,
      },
    });
    return this.toDomain(updated);
  }

  async delete(id: string): Promise<void> {
    await this.prisma.user.delete({ where: { id } });
  }

  private toDomain(raw: any): User {
    return User.create(
      {
        email: new Email(raw.email),
        password: raw.password,
        role: raw.role as UserRole,
        isActive: raw.isActive,
        refreshToken: raw.refreshToken,
      },
      raw.id,
    );
  }
}

