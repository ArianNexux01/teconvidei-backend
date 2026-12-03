import { Entity } from '@shared/kernel/domain/entity.base';
import { Email } from '@shared/kernel/domain/value-objects/email.vo';
import { Phone } from '@shared/kernel/domain/value-objects/phone.vo';

export enum UserRole {
  ADMIN = 'ADMIN',
  COUPLE_ADMIN = 'COUPLE_ADMIN',
  COUPLE_PARTNER = 'COUPLE_PARTNER',
  BRIDESMAID = 'BRIDESMAID',
  GROOMSMAN = 'GROOMSMAN',
  GUEST = 'GUEST',
  VENDOR = 'VENDOR',
}

export interface UserProps {
  /** Pelo menos um de email ou phone existe sempre. */
  email?: Email;
  phone?: Phone;
  /** Hash bcrypt. Ausente em contas que só entram com Google. */
  password?: string;
  googleId?: string;
  name?: string;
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
    if (!props.email && !props.phone) {
      throw new Error('User needs an email or a phone number');
    }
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

  get email(): Email | undefined {
    return this.props.email;
  }

  get phone(): Phone | undefined {
    return this.props.phone;
  }

  get password(): string | undefined {
    return this.props.password;
  }

  get googleId(): string | undefined {
    return this.props.googleId;
  }

  get name(): string | undefined {
    return this.props.name;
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

  /** Nome legível da conta: email, senão o telefone. */
  get displayIdentifier(): string {
    return this.props.email?.getValue() ?? this.props.phone!.toString();
  }

  linkGoogle(googleId: string, name?: string): void {
    this.props.googleId = googleId;
    if (!this.props.name && name) this.props.name = name;
    this.props.updatedAt = new Date();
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
