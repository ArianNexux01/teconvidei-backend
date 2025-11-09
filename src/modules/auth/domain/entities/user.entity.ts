import { Entity } from '@shared/kernel/domain/entity.base';
import { Email } from '@shared/kernel/domain/value-objects/email.vo';

export enum UserRole {
  COUPLE_ADMIN = 'COUPLE_ADMIN',
  COUPLE_PARTNER = 'COUPLE_PARTNER',
  BRIDESMAID = 'BRIDESMAID',
  GROOMSMAN = 'GROOMSMAN',
  GUEST = 'GUEST',
  VENDOR = 'VENDOR',
}

export interface UserProps {
  email: Email;
  password: string;
  role: UserRole;
  isActive: boolean;
  refreshToken?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class User extends Entity<UserProps> {
  private constructor(props: UserProps, id?: string) {
    super(props, id);
  }

  static create(props: Omit<UserProps, 'createdAt' | 'updatedAt'>, id?: string): User {
    return new User(
      {
        ...props,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      id,
    );
  }

  protected generateId(): string {
    return crypto.randomUUID();
  }

  get email(): Email {
    return this.props.email;
  }

  get password(): string {
    return this.props.password;
  }

  get role(): UserRole {
    return this.props.role;
  }

  get isActive(): boolean {
    return this.props.isActive;
  }

  get refreshToken(): string | undefined {
    return this.props.refreshToken;
  }

  setRefreshToken(token: string | null): void {
    this.props.refreshToken = token || undefined;
    this.props.updatedAt = new Date();
  }

  deactivate(): void {
    this.props.isActive = false;
    this.props.updatedAt = new Date();
  }

  activate(): void {
    this.props.isActive = true;
    this.props.updatedAt = new Date();
  }
}

