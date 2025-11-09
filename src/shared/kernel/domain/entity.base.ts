export abstract class Entity<T> {
  protected readonly _id: string;
  protected props: T;

  constructor(props: T, id?: string) {
    this._id = id || this.generateId();
    this.props = props;
  }

  protected abstract generateId(): string;

  get id(): string {
    return this._id;
  }

  equals(entity: Entity<T>): boolean {
    if (!entity || !(entity instanceof Entity)) {
      return false;
    }
    return this._id === entity._id;
  }
}

