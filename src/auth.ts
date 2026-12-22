import {
  BadRequestException,
  applyDecorators,
  Body,
  CanActivate,
  ConflictException,
  Controller,
  createParamDecorator,
  ExecutionContext,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Post,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { ApiBearerAuth, ApiResponse, ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsString, MinLength, MaxLength } from "class-validator";
import { hash, compare } from "bcrypt";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { database } from "./database";
import { EntityManager } from "typeorm";
import { Exclude } from "class-transformer";

function ttl(key: string, max: number) {
  const n = Number(process.env[key]);
  if (!Number.isInteger(n) || n < 1 || n > max) throw Error("Invalid " + key);
  return n;
}
const minutes = ttl("ACCESS_MINUTES", 60),
  days = ttl("REFRESH_DAYS", 90);
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set JWT_SECRET (32+ characters)");
const jwt = new JwtService({ secret });
export class Profile {
  id!: string;
  email!: string;
  role!: "admin" | "user";
  @Exclude() passwordHash?: string;
}
class Credentials {
  @ApiProperty() @IsEmail() email!: string;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(72) password!: string;
}
class Login {
  @ApiProperty() @IsString() email!: string;
  @ApiProperty() @IsString() password!: string;
}
class Token {
  @ApiProperty() @IsString() refreshToken!: string;
}
export const Public = () => SetMetadata("public", true);
export const Private = () =>
  applyDecorators(
    ApiBearerAuth(),
    ApiResponse({ status: 401, description: "Invalid or missing bearer" }),
  );
export const Admin = () =>
  applyDecorators(
    Private(),
    SetMetadata("admin", true),
    ApiResponse({ status: 403, description: "Admin required" }),
  );
export const Current = createParamDecorator(
  (_, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().user,
);
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private meta: Reflector) {}
  async canActivate(ctx: ExecutionContext) {
    if (this.meta.get("public", ctx.getHandler())) return true;
    const req = ctx.switchToHttp().getRequest();
    const token = /^Bearer ([^ ]+)$/i.exec(
      req.headers.authorization || "",
    )?.[1];
    if (!token) throw new UnauthorizedException();
    try {
      const data = await jwt.verifyAsync(token, { algorithms: ["HS256"] });
      req.user = Object.assign(new Profile(), {
        id: data.sub,
        email: data.email,
        role: data.role,
      });
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
@Injectable()
export class RoleGuard implements CanActivate {
  constructor(private meta: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    return (
      !this.meta.get("admin", ctx.getHandler()) ||
      ctx.switchToHttp().getRequest().user?.role === "admin"
    );
  }
}
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
async function issue(user: Profile, db: EntityManager) {
  const refreshToken = randomBytes(48).toString("hex");
  await db.query(
    "INSERT INTO refresh_tokens(hash,user_id,expires_at) VALUES($1,$2,now()+ $3::int * interval '1 day')",
    [digest(refreshToken), user.id, days],
  );
  return {
    accessToken: jwt.sign(
      { sub: user.id, email: user.email, role: user.role },
      { expiresIn: minutes * 60, jwtid: randomUUID() },
    ),
    refreshToken,
  };
}
@Controller("auth")
export class AuthController {
  @Public() @Post("register") async register(@Body() c: Credentials) {
    if (Buffer.byteLength(c.password) > 72) throw new BadRequestException();
    const [u] = await database.query(
      "INSERT INTO users(email,password_hash) VALUES(lower($1),$2) ON CONFLICT DO NOTHING RETURNING id,email,role",
      [c.email, await hash(c.password, 12)],
    );
    if (!u) throw new ConflictException();
    return Object.assign(new Profile(), u);
  }
  @Public() @Post("login") @HttpCode(200) async login(@Body() c: Login) {
    const [u] = await database.query(
      "SELECT * FROM users WHERE email=lower($1)",
      [c.email],
    );
    if (
      !u ||
      Buffer.byteLength(c.password) > 72 ||
      !(await compare(c.password, u.password_hash))
    )
      throw new UnauthorizedException("Invalid credentials");
    return issue(u, database.manager);
  }
  @Public() @Post("refresh") @HttpCode(200) refresh(@Body() t: Token) {
    return database.transaction(async (db) => {
      const rows = await db.query(
        "DELETE FROM refresh_tokens r USING users u WHERE r.user_id=u.id AND r.hash=$1 AND r.expires_at>now() RETURNING u.id,u.email,u.role",
        [digest(t.refreshToken)],
      );
      const user = rows[0]?.[0] ?? rows[0];
      if (!user?.id) throw new UnauthorizedException();
      return issue(user, db);
    });
  }
  @Private() @Post("logout") @HttpCode(204) async logout(
    @Current() u: Profile,
    @Body() t: Token,
  ) {
    const result = await database.query(
      "DELETE FROM refresh_tokens WHERE hash=$1 AND user_id=$2 RETURNING user_id",
      [digest(t.refreshToken), u.id],
    );
    if (!(result[0]?.length || result[0]?.user_id))
      throw new NotFoundException();
  }
  @Private() @Get("me") me(@Current() u: Profile) {
    return u;
  }
}
