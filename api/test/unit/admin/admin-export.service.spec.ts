import { NotFoundException } from '@nestjs/common';
import { ImportService } from '@api/modules/import/import.service';
import { AdminExportService } from '@api/modules/admin/admin-export.service';
import { Readable } from 'stream';

describe('AdminExportService', () => {
  it('returns the uploaded workbook bytes unchanged', async () => {
    const workbook = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0xff, 0x00]);
    const importService = {
      downloadLatestDataIngestionFile: jest
        .fn()
        .mockResolvedValue([
          'source-workbook.xlsm',
          Readable.from([workbook.subarray(0, 3), workbook.subarray(3)]),
        ]),
    };
    const service = new AdminExportService(
      importService as unknown as ImportService,
    );

    await expect(service.exportToExcel()).resolves.toEqual(workbook);
    expect(importService.downloadLatestDataIngestionFile).toHaveBeenCalledTimes(
      1,
    );
  });

  it('does not fall back when no uploaded workbook is available', async () => {
    const error = new NotFoundException('Latest data ingestion file not found');
    const importService = {
      downloadLatestDataIngestionFile: jest.fn().mockRejectedValue(error),
    };
    const service = new AdminExportService(
      importService as unknown as ImportService,
    );

    await expect(service.exportToExcel()).rejects.toBe(error);
  });
});
