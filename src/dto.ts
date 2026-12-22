import { IsEmpty } from "class-validator";
import {
  ApiProperty as Field,
  ApiPropertyOptional as Optional,
  PartialType,
} from "@nestjs/swagger";
import {
  IsNotEmpty,
  IsString,
  IsInt,
  Min,
  IsUUID,
  IsISO8601,
  Matches,
  IsArray,
  ArrayNotEmpty,
  ArrayUnique,
  ValidateNested,
  IsOptional,
  IsObject,
  IsPositive,
  Max,
} from "class-validator";
import { Type } from "class-transformer";
export class Film {
  @Field() @IsString() @Matches(/\S/) title!: string;
  @Field() @IsInt() @Min(1) durationMinutes!: number;
  @Field() @IsInt() @Min(1) releaseYear!: number;
}
export class EditFilm extends PartialType(Film, {
  skipNullProperties: false,
}) {}
export class Hall {
  @Field() @IsString() @Matches(/\S/) name!: string;
  @Field() @IsInt() @Min(1) @Max(1000) rows!: number;
  @Field() @IsInt() @Min(1) @Max(1000) seatsPerRow!: number;
}
export class Showing {
  @Field() @IsUUID() filmId!: string;
  @Field() @IsUUID() hallId!: string;
  @Field()
  @IsISO8601({ strict: true })
  @Matches(/T\d\d:\d\d/)
  startsAt!: string;
  @Field() @IsInt() @IsPositive() price!: number;
}
export class Filter {
  @Optional() @IsOptional() @IsUUID() filmId?: string;
  @Optional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  date?: string;
}
export class Seat {
  @Field() @IsInt() @Min(1) row!: number;
  @Field() @IsInt() @Min(1) seat!: number;
}
export const key = (s: Seat) => String(s?.row) + ":" + String(s?.seat);
export class Reserve {
  @IsEmpty() userId?: never;
  @Field({ type: [Seat] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique(key)
  @ValidateNested({ each: true })
  @IsObject({ each: true })
  @Type(() => Seat)
  seats!: Seat[];
}
