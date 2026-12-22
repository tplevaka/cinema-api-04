import { MigrationInterface, QueryRunner } from "typeorm";
export class Auth1790000000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      "CREATE TABLE users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),email text UNIQUE NOT NULL,password_hash text NOT NULL, role text NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')))",
    );
    await q.query(
      "CREATE TABLE refresh_tokens(hash text PRIMARY KEY,user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at timestamptz NOT NULL)",
    );
    await q.query(
      "ALTER TABLE bookings ADD COLUMN user_id uuid REFERENCES users(id)",
    );
    await q.query("CREATE INDEX booking_owner ON bookings(user_id)");
  }
  async down(q: QueryRunner) {
    await q.query("ALTER TABLE bookings DROP COLUMN user_id");
    await q.query("DROP TABLE refresh_tokens");
    await q.query("DROP TABLE users");
  }
}
