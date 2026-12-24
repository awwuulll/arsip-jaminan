import { buildCsv, escapeCsvCell } from './csv';

describe('csv utils', () => {
  it('melindungi sel dari formula injection dan membungkus karakter khusus', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('Budi, "Santoso"')).toBe('"Budi, ""Santoso"""');
    expect(escapeCsvCell('+628123')).toBe("'+628123");
    expect(escapeCsvCell(null)).toBe('');
  });

  it('membangun CSV dengan BOM UTF-8 dan pemisah baris CRLF untuk Excel', () => {
    const csv = buildCsv(['No. Pinjaman', 'Plafon'], [['L-1', 1500000]]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toBe('\uFEFFNo. Pinjaman,Plafon\r\nL-1,1500000');
  });
});
