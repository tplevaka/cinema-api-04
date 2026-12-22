import { ForbiddenException } from "@nestjs/common";
import { Public, Private, Current, Profile, Admin } from "./auth";
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
  Injectable,
  Module,
  Controller,
  Get,
  Post,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Query,
  Body,
} from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsIn, IsInt, IsOptional, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { database } from "./database";
import { BookingEntity, BookingSeatEntity, ShowingEntity } from "./entities";
import { Showing, Filter, Reserve, key } from "./dto";
import { HallModule, HallService } from "./halls";
import { FilmModule, FilmService } from "./films";
import { responses } from "./shared";

class ScheduleQuery extends Filter {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  page = 1;
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;
  @ApiPropertyOptional({ enum: ["asc", "desc"], default: "asc" })
  @IsOptional()
  @IsIn(["asc", "desc"])
  sort: "asc" | "desc" = "asc";
}

@Injectable()
class ScheduleService {
  private readonly showings = database.getRepository(ShowingEntity);
  private readonly bookings = database.getRepository(BookingEntity);
  constructor(
    private readonly films: FilmService,
    private readonly halls: HallService,
  ) {}

  async create(data: Showing) {
    await Promise.all([
      this.films.get(data.filmId).catch((error) => {
        if (error instanceof NotFoundException)
          throw new BadRequestException("filmId: film not found");
        throw error;
      }),
      this.halls.get(data.hallId).catch((error) => {
        if (error instanceof NotFoundException)
          throw new BadRequestException("hallId: hall not found");
        throw error;
      }),
    ]);
    const startsAt = new Date(data.startsAt);
    if (
      !Number.isFinite(startsAt.getTime()) ||
      startsAt.getTime() <= Date.now()
    )
      throw new BadRequestException("startsAt must be in the future");
    try {
      return await this.showings.save(
        this.showings.create({ ...data, startsAt }),
      );
    } catch (error) {
      if ((error as { code?: string }).code === "23503")
        throw new BadRequestException(
          "Referenced film or hall no longer exists",
        );
      throw error;
    }
  }
  private async get(id: string) {
    const showing = await this.showings.findOne({
      where: { id },
      relations: { film: true, hall: true },
    });
    if (!showing) throw new NotFoundException("Showing not found");
    return showing;
  }
  private view({ id, startsAt, price, film, hall }: ShowingEntity) {
    return { id, startsAt, price, filmTitle: film.title, hallName: hall.name };
  }
  async detail(id: string) {
    return this.view(await this.get(id));
  }
  async list({ filmId, date, page, limit, sort }: ScheduleQuery) {
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset))
      throw new BadRequestException("Page offset is too large");
    const query = this.showings
      .createQueryBuilder("showing")
      .innerJoinAndSelect("showing.film", "film")
      .innerJoinAndSelect("showing.hall", "hall");
    if (filmId) query.andWhere("showing.filmId = :filmId", { filmId });
    if (date) {
      const start = new Date(date + "T00:00:00Z");
      const end = new Date(start.getTime() + 86_400_000);
      query.andWhere("showing.startsAt >= :start AND showing.startsAt < :end", {
        start,
        end,
      });
    }
    const [rows, total] = await query
      .orderBy("showing.startsAt", sort === "desc" ? "DESC" : "ASC")
      .addOrderBy("showing.id", "ASC")
      .skip(offset)
      .take(limit)
      .getManyAndCount();
    return { items: rows.map((row) => this.view(row)), total, page, limit };
  }
  async seats(id: string) {
    const showing = await this.get(id);
    const occupied = new Set(
      (
        await database
          .getRepository(BookingSeatEntity)
          .findBy({ showingId: id })
      ).map(key),
    );
    return this.halls
      .seats(showing.hall)
      .map((seat) => ({ ...seat, isBooked: occupied.has(key(seat)) }));
  }
  async orders(id?: string) {
    if (id) await this.get(id);
    const orders = await this.bookings.find({
      where: id ? { showingId: id } : {},
      relations: { seats: true },
      order: { createdAt: "ASC", id: "ASC" },
    });
    return orders.map(({ id, showingId, totalPrice, createdAt, seats }) => ({
      id,
      showingId,
      totalPrice,
      createdAt,
      seats: seats.map(({ row, seat }) => ({ row, seat })),
    }));
  }
  async reserve(userId: string, id: string, { seats }: Reserve) {
    const showing = await this.get(id);
    if (
      seats.some(
        ({ row, seat }) =>
          row > showing.hall.rows || seat > showing.hall.seatsPerRow,
      )
    )
      throw new BadRequestException("Seat outside hall");
    const totalPrice = showing.price * seats.length;
    if (totalPrice > 2147483647)
      throw new BadRequestException(
        "Booking total exceeds the supported range",
      );
    try {
      return await database.transaction(async (manager) => {
        const bookings = manager.getRepository(BookingEntity);
        const booking = await bookings.save(
          bookings.create({ userId, showingId: id, totalPrice }),
        );
        const ordered = [...seats].sort(
          (a, b) => a.row - b.row || a.seat - b.seat,
        );
        await manager.insert(
          BookingSeatEntity,
          ordered.map(({ row, seat }) => ({
            row,
            seat,
            bookingId: booking.id,
            showingId: id,
          })),
        );
        return { ...booking, seats };
      });
    } catch (error) {
      const failure = error as { code?: string; constraint?: string };
      if (
        failure.code === "23505" &&
        failure.constraint === "unique_showing_seat"
      )
        throw new ConflictException("Already booked");
      throw error;
    }
  }
  mine(userId: string) {
    return this.bookings.find({
      where: { userId },
      relations: { showing: { film: true, hall: true }, seats: true },
    });
  }
  async cancel(id: string, u: Profile) {
    const order = await this.bookings.findOneBy({ id });
    if (!order) throw new NotFoundException();
    if (u.role !== "admin" && order.userId !== u.id)
      throw new ForbiddenException();

    if (!(await this.bookings.delete(id)).affected)
      throw new NotFoundException("Booking not found");
  }
}

@Controller()
class ScheduleController {
  constructor(private readonly service: ScheduleService) {}
  @Admin() @Post("showings") @responses(201, 400) create(
    @Body() data: Showing,
  ) {
    return this.service.create(data);
  }
  @Public() @Get("showings") @responses(200, 400) list(
    @Query() query: ScheduleQuery,
  ) {
    return this.service.list(query);
  }
  @Public() @Get("showings/:id") @responses(200, 400, 404) detail(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(id);
  }
  @Public() @Get("showings/:id/seats") @responses(200, 400, 404) seats(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.seats(id);
  }
  @Admin() @Get("bookings") @responses(200) all() {
    return this.service.orders();
  }
  @Admin() @Get("showings/:id/bookings") @responses(200, 400, 404) orders(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.orders(id);
  }
  @Private()
  @Post("showings/:id/bookings")
  @responses(201, 400, 404, 409)
  reserve(
    @Current() u: Profile,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: Reserve,
  ) {
    return this.service.reserve(u.id, id, data);
  }
  @Private() @Get("bookings/my") mine(@Current() u: Profile) {
    return this.service.mine(u.id);
  }
  @Private()
  @responses(403)
  @Delete("bookings/:id")
  @HttpCode(204)
  @responses(204, 400, 404)
  cancel(@Current() u: Profile, @Param("id", ParseUUIDPipe) id: string) {
    return this.service.cancel(id, u);
  }
}
@Module({
  imports: [FilmModule, HallModule],
  controllers: [ScheduleController],
  providers: [ScheduleService],
})
export class ScheduleModule {}
