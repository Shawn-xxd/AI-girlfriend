import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Post,
  Query,
  Req,
  UseGuards,
  Header,
} from '@nestjs/common';
import { z } from 'zod';
import {
  adminCharacterInput,
  adminPhotoInput,
  adminPhotoAppendInput,
  adminPhotoCollectionInput,
  adminPhotoDeleteInput,
  adminGlobalLevelsInput,
  adminUploadInput,
} from '@companion/shared';
import { AdminGuard, requirePublisher, type AdminRequest } from './admin.guard';
import { AdminService } from './admin.service';
function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success)
    throw new BadRequestException(
      r.error.issues.map((x) => x.message).join('；'),
    );
  return r.data;
}
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(@Inject(AdminService) private readonly service: AdminService) {}
  @Post('photos/delete') photoDelete(
    @Req() req: AdminRequest,
    @Body() body: unknown,
  ) {
    return this.service.deletePhoto(
      req.admin,
      parse(adminPhotoDeleteInput, body),
    );
  }
  @Get('me') @Header('Cache-Control', 'no-store') me(@Req() req: AdminRequest) {
    return req.admin;
  }
  @Get('characters') @Header('Cache-Control', 'no-store') characters(
    @Query('before') before?: string,
    @Query('search') search?: string,
  ) {
    return this.service.characters(
      before ? parse(z.uuid(), before) : undefined,
      search ? parse(z.string().trim().max(100), search) : undefined,
    );
  }
  @Get('users') @Header('Cache-Control', 'no-store') users(
    @Req() req: AdminRequest,
    @Query('before') before?: string,
  ) {
    requirePublisher(req.admin);
    return this.service.users(before ? parse(z.uuid(), before) : undefined);
  }
  @Post('characters') charactersSave(
    @Req() req: AdminRequest,
    @Body() body: unknown,
  ) {
    return this.service.saveCharacter(
      req.admin,
      parse(adminCharacterInput, body),
    );
  }
  @Get('photos') @Header('Cache-Control', 'no-store') photos(
    @Query('characterId') id: string,
    @Query('ordered') ordered?: string,
  ) {
    if (ordered !== undefined) parse(z.literal('1'), ordered);
    return this.service.photos(parse(z.uuid(), id), ordered === '1');
  }
  @Post('photos') photoSave(@Req() req: AdminRequest, @Body() body: unknown) {
    return this.service.savePhoto(req.admin, parse(adminPhotoInput, body));
  }
  @Post('photos/append') photoAppend(
    @Req() req: AdminRequest,
    @Body() body: unknown,
  ) {
    return this.service.appendPhoto(
      req.admin,
      parse(adminPhotoAppendInput, body),
    );
  }
  @Post('photos/collection') collectionSave(
    @Req() req: AdminRequest,
    @Body() body: unknown,
  ) {
    return this.service.savePhotoCollection(
      req.admin,
      parse(adminPhotoCollectionInput, body),
    );
  }
  @Get('global-levels') @Header('Cache-Control', 'no-store') globalLevels() {
    return this.service.globalLevels();
  }
  @Post('global-levels') globalLevelsSave(
    @Req() req: AdminRequest,
    @Body() body: unknown,
  ) {
    return this.service.saveGlobalLevels(
      req.admin,
      parse(adminGlobalLevelsInput, body),
    );
  }
  @Get('audit') @Header('Cache-Control', 'no-store') audit(
    @Query('before') before?: string,
  ) {
    return this.service.audit(
      before ? parse(z.string().regex(/^[0-9]{1,18}$/), before) : undefined,
    );
  }
  @Post('uploads') upload(@Req() req: AdminRequest, @Body() body: unknown) {
    return this.service.upload(
      req.admin,
      parse(adminUploadInput, body).contentType,
    );
  }
  @Post('preview') preview(@Body() body: unknown) {
    return this.service.preview(
      parse(
        z
          .object({
            path: z
              .string()
              .min(1)
              .max(512)
              .refine(
                (x) =>
                  !x.includes('..') &&
                  !x.startsWith('/') &&
                  ![...x].some((c) => c.charCodeAt(0) < 32),
              ),
          })
          .strict(),
        body,
      ).path,
    );
  }
}
