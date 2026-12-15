import { Injectable } from '@nestjs/common';
import { ImportService } from '@api/modules/import/import.service';

@Injectable()
export class AdminExportService {
  constructor(private readonly importService: ImportService) {}

  async exportToExcel(): Promise<Buffer> {
    const [, fileStream] =
      await this.importService.downloadLatestDataIngestionFile();
    const chunks: Buffer[] = [];

    for await (const chunk of fileStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }

    return Buffer.concat(chunks);
  }
}
