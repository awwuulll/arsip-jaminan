import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { BackupComponent } from './backup.component';
import { BackupService } from '../../services/backup.service';

const COUNTS = { cif: 2, loans: 3, jaminan: 4, slots: 5 };

function stubService() {
  return {
    summary: vi.fn(async () => COUNTS),
    lastBackupAt: vi.fn(() => '2026-01-02T03:04:05.000Z'),
    downloadBackup: vi.fn(async () => COUNTS),
    downloadBackupXlsx: vi.fn(async () => COUNTS),
    readFile: vi.fn(),
    downloadSafetyCopy: vi.fn(async () => undefined),
    applyImport: vi.fn(async () => COUNTS),
  };
}

describe('BackupComponent', () => {
  async function create(stub: ReturnType<typeof stubService>) {
    await TestBed.configureTestingModule({
      imports: [BackupComponent],
      providers: [provideNoopAnimations(), { provide: BackupService, useValue: stub }],
    }).compileComponents();

    const fixture = TestBed.createComponent(BackupComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('menampilkan jumlah data dari database', async () => {
    const fixture = await create(stubService());
    const numbers = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.card p'),
    ).map((el) => el.textContent?.trim());

    expect(numbers).toEqual(['2', '3', '4', '5']);
  });

  it('menampilkan waktu backup terakhir', async () => {
    const fixture = await create(stubService());
    const text = (fixture.nativeElement as HTMLElement).querySelector('.muted')?.textContent ?? '';

    expect(text).toContain('Backup terakhir:');
    expect(text).not.toContain('belum pernah');
  });

  it('mengunduh backup saat tombol ditekan', async () => {
    const stub = stubService();
    const fixture = await create(stub);

    const button = (fixture.nativeElement as HTMLElement)
      .querySelectorAll('button')
      .item(0) as HTMLButtonElement;
    button.click();

    expect(stub.downloadBackup).toHaveBeenCalled();
  });

  it('mengunduh backup XLSX saat tombol Unduh XLSX ditekan', async () => {
    const stub = stubService();
    const fixture = await create(stub);

    const button = (fixture.nativeElement as HTMLElement)
      .querySelectorAll('button')
      .item(1) as HTMLButtonElement;
    button.click();

    expect(stub.downloadBackupXlsx).toHaveBeenCalled();
  });
});
