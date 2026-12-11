import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaService } from './prisma/prisma.service';

describe('AppController', () => {
  let appController: AppController;
  let prismaMock: { $queryRaw: jest.Mock };

  beforeEach(async () => {
    prismaMock = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('returns status ok when database responds', async () => {
      const result = await appController.getHealth();
      expect(result.status).toBe('ok');
      expect(result.database).toBe('up');
      expect(typeof result.uptimeSeconds).toBe('number');
      expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('throws ServiceUnavailableException (503) when database is unreachable', async () => {
      prismaMock.$queryRaw.mockRejectedValueOnce(new Error('DB down'));
      await expect(appController.getHealth()).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
