import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from "typeorm";

@Entity("films")
export class FilmEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("varchar") title!: string;
  @Column("integer", { name: "duration_minutes" }) durationMinutes!: number;
  @Column("integer", { name: "release_year" }) releaseYear!: number;
}

@Entity("halls")
export class HallEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("varchar", { unique: true }) name!: string;
  @Column("integer") rows!: number;
  @Column("integer", { name: "seats_per_row" }) seatsPerRow!: number;
}

@Entity("showings")
export class ShowingEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "film_id" }) filmId!: string;
  @Column("uuid", { name: "hall_id" }) hallId!: string;
  @ManyToOne(() => FilmEntity, { nullable: false })
  @JoinColumn({ name: "film_id" })
  film!: FilmEntity;
  @ManyToOne(() => HallEntity, { nullable: false })
  @JoinColumn({ name: "hall_id" })
  hall!: HallEntity;
  @Column("timestamptz", { name: "starts_at" }) startsAt!: Date;
  @Column("integer") price!: number;
}

@Entity("bookings")
export class BookingEntity {
  @Column("uuid", { name: "user_id", nullable: true }) userId!: string;
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "showing_id" }) showingId!: string;
  @ManyToOne(() => ShowingEntity, { nullable: false })
  @JoinColumn({ name: "showing_id" })
  showing!: ShowingEntity;
  @Column("integer", { name: "total_price" }) totalPrice!: number;
  @CreateDateColumn({ type: "timestamptz", name: "created_at" })
  createdAt!: Date;
  @OneToMany(() => BookingSeatEntity, (seat) => seat.booking)
  seats!: BookingSeatEntity[];
}

@Entity("booking_seats")
@Index("unique_showing_seat", ["showingId", "row", "seat"], { unique: true })
export class BookingSeatEntity {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column("uuid", { name: "booking_id" }) bookingId!: string;
  @Column("uuid", { name: "showing_id" }) showingId!: string;
  @ManyToOne(() => BookingEntity, (booking) => booking.seats, {
    nullable: false,
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "booking_id" })
  booking!: BookingEntity;
  @ManyToOne(() => ShowingEntity, { nullable: false })
  @JoinColumn({ name: "showing_id" })
  showing!: ShowingEntity;
  @Column("integer") row!: number;
  @Column("integer") seat!: number;
}

export const entities = [
  FilmEntity,
  HallEntity,
  ShowingEntity,
  BookingEntity,
  BookingSeatEntity,
];
