import { Auth1790000000000 } from "./migrations/Auth";
import "dotenv/config";
import { DataSource } from "typeorm";
import { entities } from "./entities";
import { Cinema1760000000000 } from "./migrations/1760000000000-Cinema";

const connection =
  process.env.DATABASE_URL ??
  "postgresql://cinema:cinema_dev@127.0.0.1:5432/cinema";
const url = new URL(connection);
if (
  !["postgres:", "postgresql:"].includes(url.protocol) ||
  !url.hostname ||
  url.pathname.length < 2
) {
  throw new Error("DATABASE_URL must point to a PostgreSQL database");
}

export const database = new DataSource({
  type: "postgres",
  url: connection,
  entities,
  migrations: [Cinema1760000000000, Auth1790000000000],
  synchronize: false,
  poolSize: process.env.DB_POOL_SIZE ? Number(process.env.DB_POOL_SIZE) : 10,
});
