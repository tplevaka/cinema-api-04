import type { MigrationInterface, QueryRunner } from "typeorm";

export class Cinema1760000000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      `CREATE TABLE films (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title varchar NOT NULL,duration_minutes integer NOT NULL CHECK(duration_minutes>0),release_year integer NOT NULL)`,
    );
    await runner.query(
      `CREATE TABLE halls (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name varchar NOT NULL UNIQUE,rows integer NOT NULL CHECK(rows>0),seats_per_row integer NOT NULL CHECK(seats_per_row>0))`,
    );
    await runner.query(
      `CREATE TABLE showings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), film_id uuid NOT NULL REFERENCES films(id),hall_id uuid NOT NULL REFERENCES halls(id),starts_at timestamptz NOT NULL,price integer NOT NULL CHECK(price>0))`,
    );
    await runner.query(
      `CREATE TABLE bookings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), showing_id uuid NOT NULL REFERENCES showings(id),total_price integer NOT NULL CHECK(total_price>0),created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(id,showing_id))`,
    );
    await runner.query(
      `CREATE TABLE booking_seats (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL,showing_id uuid NOT NULL REFERENCES showings(id),row integer NOT NULL CHECK(row>0),seat integer NOT NULL CHECK(seat>0),FOREIGN KEY(booking_id,showing_id) REFERENCES bookings(id,showing_id) ON DELETE CASCADE)`,
    );
    await runner.query(
      "CREATE UNIQUE INDEX unique_showing_seat ON booking_seats (showing_id, row, seat)",
    );
    await runner.query(
      "CREATE INDEX showing_schedule ON showings (starts_at, id)",
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query("DROP TABLE booking_seats");
    await runner.query("DROP TABLE bookings");
    await runner.query("DROP TABLE showings");
    await runner.query("DROP TABLE halls");
    await runner.query("DROP TABLE films");
  }
}
