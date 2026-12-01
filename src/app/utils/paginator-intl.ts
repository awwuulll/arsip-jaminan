import { Injectable } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

@Injectable()
export class IndonesianPaginatorIntl extends MatPaginatorIntl {
  override itemsPerPageLabel = 'Baris per halaman:';
  override nextPageLabel = 'Halaman berikutnya';
  override previousPageLabel = 'Halaman sebelumnya';
  override firstPageLabel = 'Halaman pertama';
  override lastPageLabel = 'Halaman terakhir';

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    if (length === 0 || pageSize === 0) {
      return `0 dari ${length}`;
    }
    const startIndex = page * pageSize;
    const endIndex =
      startIndex < length ? Math.min(startIndex + pageSize, length) : startIndex + pageSize;
    return `${startIndex + 1} – ${endIndex} dari ${length}`;
  };
}
