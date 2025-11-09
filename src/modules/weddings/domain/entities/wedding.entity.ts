import { Entity } from '@shared/kernel/domain/entity.base';

export enum WeddingStatus {
  PLANNING = 'PLANNING',
  CONFIRMED = 'CONFIRMED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export interface WeddingProps {
  coupleName1: string;
  coupleName2: string;
  weddingDate?: Date;
  ceremonyTime?: string;
  receptionTime?: string;
  status: WeddingStatus;
  slug?: string;
  publicPageEnabled: boolean;
  templateTheme: string;
  customMessage?: string;
  venueName?: string;
  venueAddress?: string;
  story?: string;
  ceremonyVenue?: string;
  ceremonyAddress?: string;
  receptionVenue?: string;
  receptionAddress?: string;
  dressCode?: string;
  createdAt: Date;
  updatedAt: Date;
}

export class Wedding extends Entity<WeddingProps> {
  private constructor(props: WeddingProps, id?: string) {
    super(props, id);
  }

  static create(props: Omit<WeddingProps, 'createdAt' | 'updatedAt'>, id?: string): Wedding {
    return new Wedding(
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

  get coupleName1(): string {
    return this.props.coupleName1;
  }

  get coupleName2(): string {
    return this.props.coupleName2;
  }

  get weddingDate(): Date | undefined {
    return this.props.weddingDate;
  }

  get status(): WeddingStatus {
    return this.props.status;
  }

  get slug(): string | undefined {
    return this.props.slug;
  }

  updateDetails(details: Partial<WeddingProps>): void {
    Object.assign(this.props, details);
    this.props.updatedAt = new Date();
  }

  enablePublicPage(): void {
    this.props.publicPageEnabled = true;
    this.props.updatedAt = new Date();
  }

  disablePublicPage(): void {
    this.props.publicPageEnabled = false;
    this.props.updatedAt = new Date();
  }
}

