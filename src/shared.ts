import {
  Injectable,
  Module,
  NotFoundException,
  ConflictException,
  applyDecorators,
} from "@nestjs/common";
import { ApiResponse } from "@nestjs/swagger";
import { randomUUID } from "node:crypto";
export function responses(...codes: number[]) {
  return applyDecorators(
    ...codes.map((status) =>
      ApiResponse({
        status,
        description: (
          {
            200: "OK",
            201: "Created",
            204: "Deleted",
            400: "Invalid input",
            404: "Not found",
            409: "Conflict",
          } as Record<number, string>
        )[status],
      }),
    ),
  );
}
export class Store<T extends object> {
  private readonly items: Array<T & { id: string }> = [];
  create(data: T) {
    const item = { ...data, id: randomUUID() };
    this.items.push(item);
    return item;
  }
  all() {
    return this.items.slice();
  }
  find(id: string) {
    return this.items.find((x) => x.id === id);
  }
  get(id: string) {
    const item = this.find(id);
    if (!item) throw new NotFoundException();
    return item;
  }
  remove(id: string) {
    this.items.splice(this.items.indexOf(this.get(id)), 1);
  }
}
@Injectable()
export class ScheduleLinks {
  private readonly used = new Set<string>();
  link(...ids: string[]) {
    ids.forEach((id) => this.used.add(id));
  }
  check(id: string) {
    if (this.used.has(id))
      throw new ConflictException("Referenced by a showing");
  }
}
@Module({ providers: [ScheduleLinks], exports: [ScheduleLinks] })
export class SharedModule {}
