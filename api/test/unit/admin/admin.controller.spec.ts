import type { Response } from 'express';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { AdminController } from '@api/modules/admin/admin.controller';
import { AdminExportService } from '@api/modules/admin/admin-export.service';
import { AuthenticationService } from '@api/modules/auth/authentication.service';
import { JwtCookieAuthGuard } from '@api/modules/auth/guards/jwt-cookie-auth.guard';
import { RolesGuard } from '@api/modules/auth/guards/roles.guard';
import { ROLES_KEY } from '@api/modules/auth/decorators/roles.decorator';
import { CustomProjectsService } from '@api/modules/custom-projects/custom-projects.service';
import { UsersService } from '@api/modules/users/users.service';
import { ROLES } from '@shared/entities/users/roles.enum';

describe('AdminController Excel export', () => {
  it('registers the download route under the admin controller', () => {
    expect(
      Reflect.getMetadata(PATH_METADATA, AdminController.prototype.exportExcel),
    ).toBe('admin/export/xlsx');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        AdminController.prototype.exportExcel,
      ),
    ).toBe(0);
  });

  it('inherits JWT authentication and admin-role guards', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AdminController)).toEqual([
      JwtCookieAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, AdminController)).toEqual([
      ROLES.ADMIN,
    ]);
  });

  it('sends the generated workbook with download headers', async () => {
    const workbook = Buffer.from('workbook');
    const adminExport = {
      exportToExcel: jest.fn().mockResolvedValue(workbook),
    };
    const response = {
      set: jest.fn(),
      send: jest.fn(),
    };
    const controller = new AdminController(
      {} as AuthenticationService,
      adminExport as unknown as AdminExportService,
      {} as UsersService,
      {} as CustomProjectsService,
    );

    await controller.exportExcel(response as unknown as Response);

    expect(response.set).toHaveBeenCalledWith({
      'Content-Type': 'application/vnd.ms-excel.sheet.macroEnabled.12',
      'Content-Disposition': expect.stringMatching(
        /^attachment; filename="blue-carbon-dataset-\d{4}-\d{2}-\d{2}\.xlsm"$/,
      ),
      'Content-Length': String(workbook.length),
    });
    expect(response.send).toHaveBeenCalledWith(workbook);
  });

  it('propagates workbook generation failures', async () => {
    const error = new Error('dataset export failed');
    const adminExport = {
      exportToExcel: jest.fn().mockRejectedValue(error),
    };
    const response = {
      set: jest.fn(),
      send: jest.fn(),
    };
    const controller = new AdminController(
      {} as AuthenticationService,
      adminExport as unknown as AdminExportService,
      {} as UsersService,
      {} as CustomProjectsService,
    );

    await expect(
      controller.exportExcel(response as unknown as Response),
    ).rejects.toThrow(error);
    expect(response.set).not.toHaveBeenCalled();
    expect(response.send).not.toHaveBeenCalled();
  });
});
