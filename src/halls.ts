import { Public, Private, Current, Profile, Admin } from "./auth";
import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  NotFoundException,
} from "@nestjs/common";
import { Hall } from "./dto";
import { HallEntity } from "./entities";
import { database } from "./database";
import { responses } from "./shared";

@Injectable()
export class HallService {
  private readonly records = database.getRepository(HallEntity);
  async get(id: string) {
    const record = await this.records.findOneBy({ id });
    if (!record) throw new NotFoundException("Hall not found");
    return record;
  }
  all() {
    return this.records.find({ order: { id: "ASC" } });
  }
  async create(data: Hall) {
    try {
      return await this.records.save(this.records.create(data));
    } catch (error) {
      if ((error as { code?: string }).code === "23505")
        throw new ConflictException("Hall name already exists");
      throw error;
    }
  }
  async remove(id: string) {
    try {
      const result = await this.records.delete(id);
      if (!result.affected) throw new NotFoundException("Hall not found");
    } catch (error) {
      if ((error as { code?: string }).code === "23503")
        throw new ConflictException("Referenced by a showing");
      throw error;
    }
  }
  seats(hall: Hall) {
    return Array.from({ length: hall.rows * hall.seatsPerRow }, (_, index) => ({
      row: Math.floor(index / hall.seatsPerRow) + 1,
      seat: (index % hall.seatsPerRow) + 1,
    }));
  }
  async detail(id: string) {
    const hall = await this.get(id);
    return { ...hall, seats: this.seats(hall) };
  }
}

@Controller("halls")
class HallController {
  constructor(private readonly service: HallService) {}
  @Public() @Get() @responses(200) all() {
    return this.service.all();
  }
  @Public() @Get(":id") @responses(200, 400, 404) get(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(id);
  }
  @Admin() @Post() @responses(201, 400, 409) create(@Body() data: Hall) {
    return this.service.create(data);
  }

  @Admin() @Delete(":id") @HttpCode(204) @responses(204, 400, 404, 409) remove(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
@Module({
  controllers: [HallController],
  providers: [HallService],
  exports: [HallService],
})
export class HallModule {}
