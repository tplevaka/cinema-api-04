import { database } from "./database";
import { hash } from "bcrypt";
import { isEmail } from "class-validator";
async function seed() {
  const email = process.env.ADMIN_EMAIL?.toLowerCase(),
    pw = process.env.ADMIN_PASSWORD;
  if (
    !email ||
    !isEmail(email) ||
    !pw ||
    pw.length < 12 ||
    Buffer.byteLength(pw) > 72
  )
    throw Error("Invalid administrator configuration");
  await database.initialize();
  try {
    await database.transaction(async (db) => {
      const [admin] = await db.query(
        "INSERT INTO users(email,password_hash,role) VALUES($1,$2,'admin') ON CONFLICT(email) DO UPDATE SET email=excluded.email RETURNING id,role",
        [email, await hash(pw, 12)],
      );
      if (admin.role !== "admin") throw Error("Email already taken");
      const id = (n: number) =>
        "10000000-0000-4000-8000-" + String(n).padStart(12, "0");
      for (let i = 0; i < 2; i++) {
        await db.query(
          "INSERT INTO films(id,title,duration_minutes,release_year) VALUES($1,$2,120,2025) ON CONFLICT DO NOTHING",
          [id(i), ["Skyline", "River"][i]],
        );
        await db.query(
          "INSERT INTO halls(id,name,rows,seats_per_row) VALUES($1,$2,8,10) ON CONFLICT DO NOTHING",
          [id(i + 2), "Room " + (i + 1)],
        );
      }
      for (let i = 0; i < 4; i++)
        await db.query(
          "INSERT INTO showings(id,film_id,hall_id,starts_at,price) VALUES($1,$2,$3,current_date + $4::int + time '18:00',150) ON CONFLICT DO NOTHING",
          [id(i + 4), id(i % 2), id(2 + (i % 2)), i + 1],
        );
      await db.query(
        "INSERT INTO bookings(id,showing_id,total_price,user_id) VALUES($1,$2,150,$3) ON CONFLICT DO NOTHING",
        [id(8), id(4), admin.id],
      );
      await db.query(
        "INSERT INTO booking_seats(id,booking_id,showing_id,row,seat) VALUES($1,$2,$3,1,1) ON CONFLICT(id) DO NOTHING",
        [id(9), id(8), id(4)],
      );
    });
  } finally {
    await database.destroy();
  }
}
void seed();
