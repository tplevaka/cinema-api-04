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
import { Film, EditFilm } from "./dto";
import { FilmEntity } from "./entities";
import { database } from "./database";
import { responses } from "./shared";

@Injectable()
export class FilmService {
  private readonly records = database.getRepository(FilmEntity);
  async get(id: string) {
    const record = await this.records.findOneBy({ id });
    if (!record) throw new NotFoundException("Film not found");
    return record;
  }
  all() {
    return this.records.find({ order: { id: "ASC" } });
  }
  async create(data: Film) {
    try {
      return await this.records.save(this.records.create(data));
    } catch (error) {
      throw error;
    }
  }
  async remove(id: string) {
    try {
      const result = await this.records.delete(id);
      if (!result.affected) throw new NotFoundException("Film not found");
    } catch (error) {
      if ((error as { code?: string }).code === "23503")
        throw new ConflictException("Referenced by a showing");
      throw error;
    }
  }
  async edit(id: string, data: EditFilm) {
    if (
      Object.keys(data).some((key) => data[key as keyof EditFilm] !== undefined)
    )
      await this.records.update(id, data);
    return this.get(id);
  }
}

@Controller("films")
class FilmController {
  constructor(private readonly service: FilmService) {}
  @Public() @Get() @responses(200) all() {
    return this.service.all();
  }
  @Public() @Get(":id") @responses(200, 400, 404) get(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.get(id);
  }
  @Admin() @Post() @responses(201, 400) create(@Body() data: Film) {
    return this.service.create(data);
  }
  @Admin() @Patch(":id") @responses(200, 400, 404) edit(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() data: EditFilm,
  ) {
    return this.service.edit(id, data);
  }
  @Admin() @Delete(":id") @HttpCode(204) @responses(204, 400, 404, 409) remove(
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(id);
  }
}
@Module({
  controllers: [FilmController],
  providers: [FilmService],
  exports: [FilmService],
})
export class FilmModule {}
