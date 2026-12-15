import {
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { Readable } from 'stream';
import { EntityPreprocessor } from '@api/modules/import/services/entity.preprocessor';
import { ExcelParserInterface } from '@api/modules/import/services/excel-parser.interface';
import { DataIngestionExcelParser } from '@api/modules/import/parser/data-ingestion.xlsx-parser';
import { ImportRepository } from '@api/modules/import/import.repostiory';
import { ImportService } from '@api/modules/import/import.service';
import { S3Service } from '@api/modules/import/s3.service';
import { ProjectsService } from '@api/modules/projects/projects.service';
import { ModelComponentsVersionEntity } from '@shared/entities/model-versioning/model-components-version.entity';

describe('ImportService latest data ingestion download', () => {
  const createService = (
    latestDataIngestion: ModelComponentsVersionEntity | null,
    fileStream?: Readable,
  ) => {
    const repository = {
      find: jest
        .fn()
        .mockResolvedValue(latestDataIngestion ? [latestDataIngestion] : []),
    };
    const dataSource = {
      getRepository: jest.fn().mockReturnValue(repository),
    };
    const s3Service = {
      downloadDataIngestionFile: jest.fn().mockResolvedValue(fileStream),
    };
    const unusedDependency = {} as never;
    const service = new ImportService(
      unusedDependency as DataIngestionExcelParser,
      unusedDependency as ExcelParserInterface,
      unusedDependency as ImportRepository,
      unusedDependency as EntityPreprocessor,
      unusedDependency as EventBus,
      dataSource as unknown as DataSource,
      unusedDependency as ProjectsService,
      s3Service as unknown as S3Service,
    );

    return { service, repository, dataSource, s3Service };
  };

  it('downloads the latest uploaded workbook from its recorded S3 path', async () => {
    const ingestion = new ModelComponentsVersionEntity();
    ingestion.createdAt = new Date('2026-12-02T18:25:00.000Z');
    ingestion.filePath =
      'data-ingestion/2026-12-02T18-25-00-000Z/source-workbook.xlsm';
    const stream = Readable.from([Buffer.from('workbook')]);
    const { service, repository, dataSource, s3Service } = createService(
      ingestion,
      stream,
    );

    const [fileName, downloadedStream] =
      await service.downloadLatestDataIngestionFile();

    expect(fileName).toBe('source-workbook.xlsm');
    expect(downloadedStream).toBe(stream);
    expect(dataSource.getRepository).toHaveBeenCalledWith(
      ModelComponentsVersionEntity,
    );
    expect(repository.find).toHaveBeenCalledWith({
      order: { createdAt: 'DESC' },
      take: 1,
    });
    expect(s3Service.downloadDataIngestionFile).toHaveBeenCalledWith(
      ingestion.filePath,
    );
  });

  it('fails when there is no latest uploaded workbook', async () => {
    const { service, s3Service } = createService(null);

    await expect(service.downloadLatestDataIngestionFile()).rejects.toThrow(
      NotFoundException,
    );
    expect(s3Service.downloadDataIngestionFile).not.toHaveBeenCalled();
  });

  it('does not fall back to an older snapshot when the latest version has no file', async () => {
    const ingestion = new ModelComponentsVersionEntity();
    ingestion.createdAt = new Date('2026-12-02T18:25:00.000Z');
    ingestion.filePath = null;
    const { service, s3Service } = createService(ingestion);

    await expect(service.downloadLatestDataIngestionFile()).rejects.toThrow(
      NotFoundException,
    );
    expect(s3Service.downloadDataIngestionFile).not.toHaveBeenCalled();
  });

  it('fails explicitly when the latest workbook is missing from S3', async () => {
    const ingestion = new ModelComponentsVersionEntity();
    ingestion.createdAt = new Date('2026-12-02T18:25:00.000Z');
    ingestion.filePath = 'data-ingestion/source-workbook.xlsm';
    const { service } = createService(ingestion);

    await expect(service.downloadLatestDataIngestionFile()).rejects.toThrow(
      InternalServerErrorException,
    );
  });
});
