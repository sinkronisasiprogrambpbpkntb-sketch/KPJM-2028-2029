import {
  Award,
  BookmarkCheck,
  CheckSquare,
  Crosshair,
  Download,
  FileSpreadsheet,
  FileText,
  MapPin,
  Printer,
  Search,
  Star,
  Edit3,
  Trash2,
  X,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import {
  formatAlokasiRp1000,
  formatAngkaId,
  KABUPATEN_KOTA_NTB,
  KATEGORI_LIST,
  KategoriKode,
  UsulanProgram,
} from '../types/usulan';

interface UsulanTableProps {
  items: UsulanProgram[];
  loading: boolean;
  seededPdf2028: boolean;
  importingSeed: boolean;
  resolvingId: string | null;
  savingPrioritas: boolean;
  savingBpbpk: boolean;
  savingMpCk: boolean;
  selectedId: string | null;
  checkedIds: string[];
  filterKabupaten: string;
  onFilterKabupatenChange: (kab: string) => void;
  onToggleCheck: (id: string) => void;
  onToggleCheckMany: (ids: string[], checked: boolean) => void;
  onClearChecked: () => void;
  onAddCheckedToPrioritas: () => Promise<void>;
  onRemoveCheckedFromPrioritas: () => Promise<void>;
  onAddCheckedToBpbpk: () => Promise<void>;
  onRemoveCheckedFromBpbpk: () => Promise<void>;
  onAddCheckedToMpCk: () => Promise<void>;
  onRemoveCheckedFromMpCk: () => Promise<void>;
  onImportSeed: () => Promise<void>;
  onSelectItem: (item: UsulanProgram) => void;
  onEditItem: (item: UsulanProgram) => void;
  onDeleteItem: (item: UsulanProgram) => Promise<void>;
  onGeocodeItem: (item: UsulanProgram) => Promise<void>;
  onPinOnMapForItem: (item: UsulanProgram) => void;
  onPreviewPdf?: (filteredItems: UsulanProgram[], filterLabel: string) => void;
  onPrintPdf?: (filteredItems: UsulanProgram[], filterLabel: string) => void;
}

export function UsulanTable({
  items,
  loading,
  seededPdf2028,
  importingSeed,
  resolvingId,
  savingPrioritas,
  savingBpbpk,
  savingMpCk,
  selectedId,
  checkedIds,
  filterKabupaten,
  onFilterKabupatenChange,
  onToggleCheck,
  onToggleCheckMany,
  onClearChecked,
  onAddCheckedToPrioritas,
  onRemoveCheckedFromPrioritas,
  onAddCheckedToBpbpk,
  onRemoveCheckedFromBpbpk,
  onAddCheckedToMpCk,
  onRemoveCheckedFromMpCk,
  onImportSeed,
  onSelectItem,
  onEditItem,
  onDeleteItem,
  onGeocodeItem,
  onPinOnMapForItem,
  onPreviewPdf,
  onPrintPdf,
}: UsulanTableProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterKategori, setFilterKategori] = useState<'ALL' | KategoriKode>('ALL');
  const [filterTahun, setFilterTahun] = useState<'ALL' | 2028 | 2029>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Usulan Baru' | 'Stok Program'>('ALL');
  const [filterPeta, setFilterPeta] = useState<'ALL' | 'MAPPED' | 'UNMAPPED'>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (filterKategori !== 'ALL' && item.kategoriKode !== filterKategori) return false;
      if (filterTahun !== 'ALL' && item.tahunPengusulan !== filterTahun) return false;
      if (filterStatus !== 'ALL' && item.statusUsulan !== filterStatus) return false;
      if (filterKabupaten !== 'ALL' && item.kabupatenKota !== filterKabupaten) return false;
      if (filterPeta === 'MAPPED' && (item.latitude === null || item.longitude === null))
        return false;
      if (filterPeta === 'UNMAPPED' && item.latitude !== null && item.longitude !== null)
        return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          item.kegiatan.toLowerCase().includes(q) ||
          item.lokasi.toLowerCase().includes(q) ||
          item.kabupatenKota.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    items,
    filterKategori,
    filterTahun,
    filterStatus,
    filterKabupaten,
    filterPeta,
    searchTerm,
  ]);

  const tableFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (filterKategori !== 'ALL') parts.push(`Sektor ${filterKategori}`);
    if (filterKabupaten !== 'ALL') parts.push(filterKabupaten);
    if (filterTahun !== 'ALL') parts.push(`TA ${filterTahun}`);
    if (filterStatus !== 'ALL') parts.push(filterStatus);
    if (filterPeta === 'MAPPED') parts.push('Terpetakan');
    if (filterPeta === 'UNMAPPED') parts.push('Belum Dipetakan');
    if (searchTerm.trim()) parts.push(`Cari: "${searchTerm.trim()}"`);
    return parts.length > 0 ? `Filter Tabel: ${parts.join(' · ')}` : 'Filter Tabel: Semua Data Usulan';
  }, [
    filterKategori,
    filterKabupaten,
    filterTahun,
    filterStatus,
    filterPeta,
    searchTerm,
  ]);

  const checkedSet = useMemo(() => new Set(checkedIds), [checkedIds]);
  const allFilteredChecked =
    filtered.length > 0 && filtered.every((row) => checkedSet.has(row.id));
  const anyCheckedIsPrioritas = useMemo(
    () => items.some((row) => checkedSet.has(row.id) && row.isPrioritas),
    [items, checkedSet]
  );
  const anyCheckedIsBpbpk = useMemo(
    () => items.some((row) => checkedSet.has(row.id) && row.isPrioritasBpbpk),
    [items, checkedSet]
  );
  const anyCheckedIsMpCk = useMemo(
    () => items.some((row) => checkedSet.has(row.id) && row.isMpCk),
    [items, checkedSet]
  );

  // Count how many priorities each Kab/Kota currently has
  const priorityCountByKab = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      if (item.isPrioritas) {
        counts[item.kabupatenKota] = (counts[item.kabupatenKota] ?? 0) + 1;
      }
    }
    return counts;
  }, [items]);

  const handleExportCsv = () => {
    const headers = [
      'Kategori',
      'No',
      'Kegiatan/KRO/RO/Usulan Program',
      'Kabupaten/Kota',
      'Lokasi',
      'Vol.',
      'Satuan',
      'Alokasi (Rp.1000)',
      'Tahun Pengusulan',
      'Status Usulan',
      'Prioritas Kab/Kota',
      'Prioritas BPBPK NTB',
      'MP-CK (6 Usulan)',
      'Latitude',
      'Longitude',
      'Sumber Koordinat',
    ];

    const escapeCsv = (v: string | number | null) => {
      if (v === null || v === undefined) return '""';
      const s = String(v).replace(/"/g, '""');
      return `"${s}"`;
    };

    const csvCounters: Record<string, number> = { A: 0, B: 0, C: 0 };
    const rows = filtered.map((r) => {
      csvCounters[r.kategoriKode] = (csvCounters[r.kategoriKode] ?? 0) + 1;
      return [
        escapeCsv(`${r.kategoriKode}. ${r.kategoriNama}`),
        escapeCsv(`${csvCounters[r.kategoriKode]}.`),
        escapeCsv(r.kegiatan),
        escapeCsv(r.kabupatenKota),
        escapeCsv(r.lokasi),
        escapeCsv(r.volume),
        escapeCsv(r.satuan),
        escapeCsv(r.alokasiRp1000),
        escapeCsv(r.tahunPengusulan),
        escapeCsv(r.statusUsulan),
        escapeCsv(r.isPrioritas ? `Prioritas ${r.prioritasUrutan ?? ''}`.trim() : 'Reguler'),
        escapeCsv(
          r.isPrioritasBpbpk
            ? `Prioritas BPBPK #${r.prioritasBpbpkUrutan ?? ''}`.trim()
            : ''
        ),
        escapeCsv(r.isMpCk ? `MP-CK #${r.mpCkUrutan ?? ''}`.trim() : ''),
        escapeCsv(r.latitude),
        escapeCsv(r.longitude),
        escapeCsv(r.koordinatSumber),
      ];
    });

    const csvContent =
      '\uFEFF' + [headers.map((h) => escapeCsv(h)).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'rekapitulasi_usulan_kpjm_ntb_2028_2029.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="rekapitulasi-tabel"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Header & Primary Actions */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Tabel 1. Rekapitulasi Usulan Program TA. 2028–2029
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Menampilkan <span className="font-mono tabular-nums font-semibold">{filtered.length}</span> dari{' '}
            <span className="font-mono tabular-nums">{items.length}</span> usulan program · Centang pilihan untuk Prioritas Kab/Kota, 10 Prioritas BPBPK NTB, maupun MP-CK
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!seededPdf2028 && (
            <button
              type="button"
              onClick={() => void onImportSeed()}
              disabled={importingSeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {importingSeed
                ? 'Mengimpor 70 Data Tabel 1...'
                : 'Muat 70 Data Tabel 1 (PDF KPJM NTB)'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV + Koordinat
          </button>

          {onPreviewPdf && (
            <button
              type="button"
              onClick={() => onPreviewPdf(filtered, tableFilterLabel)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              title="Preview dokumen PDF Tabel 1"
            >
              <FileText className="w-3.5 h-3.5" />
              Preview PDF
            </button>
          )}

          {onPrintPdf && (
            <button
              type="button"
              onClick={() => onPrintPdf(filtered, tableFilterLabel)}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              title="Unduh / cetak dokumen PDF Tabel 1"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          )}
        </div>
      </div>

      {/* Checklist Action Bar (visible when rows are checked) */}
      {checkedIds.length > 0 && (
        <div className="px-5 py-3 bg-[#0B2D5C] text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs">
            <CheckSquare className="w-4 h-4 shrink-0" />
            <span>
              <strong className="font-mono tabular-nums">{checkedIds.length}</strong> usulan program
              dipilih
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onAddCheckedToPrioritas()}
              disabled={savingPrioritas || savingBpbpk}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-amber-400 text-slate-950 rounded-md hover:bg-amber-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Star className="w-3.5 h-3.5" />
              {savingPrioritas
                ? 'Menyimpan...'
                : 'Tambahkan ke 3 Usulan Prioritas'}
            </button>

            <button
              type="button"
              onClick={() => void onAddCheckedToBpbpk()}
              disabled={savingBpbpk || savingPrioritas || savingMpCk}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-400 text-slate-950 rounded-md hover:bg-emerald-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Award className="w-3.5 h-3.5" />
              {savingBpbpk
                ? 'Menyimpan...'
                : 'Tambahkan ke 10 Prioritas BPBPK NTB'}
            </button>

            <button
              type="button"
              onClick={() => void onAddCheckedToMpCk()}
              disabled={savingMpCk || savingPrioritas || savingBpbpk}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-indigo-400 text-slate-950 rounded-md hover:bg-indigo-300 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkCheck className="w-3.5 h-3.5" />
              {savingMpCk ? 'Menyimpan...' : 'Tambahkan ke MP-CK (6 Usulan)'}
            </button>

            {anyCheckedIsPrioritas && (
              <button
                type="button"
                onClick={() => void onRemoveCheckedFromPrioritas()}
                disabled={savingPrioritas}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/15 text-white border border-white/25 rounded-md hover:bg-white/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Keluarkan Kab/Kota
              </button>
            )}

            {anyCheckedIsBpbpk && (
              <button
                type="button"
                onClick={() => void onRemoveCheckedFromBpbpk()}
                disabled={savingBpbpk}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/15 text-white border border-white/25 rounded-md hover:bg-white/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Keluarkan BPBPK
              </button>
            )}

            {anyCheckedIsMpCk && (
              <button
                type="button"
                onClick={() => void onRemoveCheckedFromMpCk()}
                disabled={savingMpCk}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/15 text-white border border-white/25 rounded-md hover:bg-white/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                Keluarkan MP-CK
              </button>
            )}

            <button
              type="button"
              onClick={onClearChecked}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white/85 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Batal Pilih
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="px-5 py-3 border-b border-slate-200 bg-slate-50/70 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari kegiatan, desa, kecamatan..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
          />
        </div>

        <div className="lg:col-span-2">
          <select
            value={filterKategori}
            onChange={(e) => setFilterKategori(e.target.value as 'ALL' | KategoriKode)}
            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Semua Sektor (A–C)</option>
            {KATEGORI_LIST.map((k) => (
              <option key={k.kode} value={k.kode}>
                {k.kode}. {k.singkat}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            value={filterKabupaten}
            onChange={(e) => onFilterKabupatenChange(e.target.value)}
            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Semua Kab/Kota</option>
            {KABUPATEN_KOTA_NTB.map((kab) => (
              <option key={kab} value={kab}>
                {kab} ({priorityCountByKab[kab] ?? 0}/3)
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-1">
          <select
            value={filterTahun}
            onChange={(e) =>
              setFilterTahun(
                e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as 2028 | 2029)
              )
            }
            className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Tahun</option>
            <option value={2028}>2028</option>
            <option value={2029}>2029</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as 'ALL' | 'Usulan Baru' | 'Stok Program')
            }
            className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Semua Status</option>
            <option value="Usulan Baru">Usulan Baru</option>
            <option value="Stok Program">Stok Program</option>
          </select>
        </div>

        <div className="lg:col-span-1">
          <select
            value={filterPeta}
            onChange={(e) =>
              setFilterPeta(e.target.value as 'ALL' | 'MAPPED' | 'UNMAPPED')
            }
            className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Lokasi</option>
            <option value="MAPPED">Terpetakan</option>
            <option value="UNMAPPED">Belum</option>
          </select>
        </div>
      </div>

      {/* Table Body */}
      {loading ? (
        <div className="p-6 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-10 bg-slate-100 rounded animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">
            {items.length === 0
              ? 'Belum ada data usulan tersimpan di ruang kerja Anda.'
              : 'Tidak ada data usulan yang cocok dengan filter saat ini.'}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {items.length === 0
              ? 'Gunakan form input di atas untuk menambah usulan baru, atau muat seluruh 70 baris data resmi Tabel 1 KPJM NTB TA. 2028–2029.'
              : 'Ubah kata kunci pencarian atau pilih filter sektor dan wilayah yang berbeda.'}
          </p>
          {items.length === 0 && !seededPdf2028 && (
            <button
              type="button"
              onClick={() => void onImportSeed()}
              disabled={importingSeed}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {importingSeed ? 'Mengimpor...' : 'Muat 70 Data Tabel 1 (PDF KPJM NTB)'}
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#0B2D5C] text-white">
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allFilteredChecked}
                    onChange={(e) =>
                      onToggleCheckMany(
                        filtered.map((r) => r.id),
                        e.target.checked
                      )
                    }
                    aria-label="Pilih semua baris yang ditampilkan"
                    className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 w-12 text-center">
                  No
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 min-w-[260px]">
                  Kegiatan/KRO/RO/Usulan Program
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 min-w-[155px]">
                  Kabupaten/Kota
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 min-w-[180px]">
                  Lokasi
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 text-right w-20">
                  Vol.
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 text-center w-20">
                  Satuan
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 text-right w-32">
                  Alokasi (Rp.1000)
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 text-center w-20">
                  Tahun
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 text-center w-32">
                  Status Usulan
                </th>
                <th className="py-2.5 px-3 font-semibold border-r border-white/15 min-w-[170px]">
                  Sebaran Titik Lokasi
                </th>
                <th className="py-2.5 px-3 font-semibold text-center w-28">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {KATEGORI_LIST.map((kat) => {
                const groupRows = filtered.filter((r) => r.kategoriKode === kat.kode);
                if (groupRows.length === 0) return null;

                return (
                  <Fragment key={kat.kode}>
                    <tr className="bg-[#0D3B75] text-white">
                      <td className="py-2 px-3 text-center border-r border-white/15">
                        <input
                          type="checkbox"
                          checked={groupRows.every((r) => checkedSet.has(r.id))}
                          onChange={(e) =>
                            onToggleCheckMany(
                              groupRows.map((r) => r.id),
                              e.target.checked
                            )
                          }
                          aria-label={`Pilih semua baris ${kat.nama}`}
                          className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
                        />
                      </td>
                      <td className="py-2 px-3 font-semibold text-center border-r border-white/15">
                        {kat.kode}.
                      </td>
                      <td colSpan={10} className="py-2 px-3 font-semibold">
                        {kat.nama} ({groupRows.length} usulan)
                      </td>
                    </tr>
                    {groupRows.map((row, index) => {
                      const isMapped = row.latitude !== null && row.longitude !== null;
                      const isSelected = selectedId === row.id;
                      const isChecked = checkedSet.has(row.id);
                      const isResolving = resolvingId === row.id;
                      const isStok = row.statusUsulan === 'Stok Program';

                      return (
                        <tr
                          key={row.id}
                          onClick={() => onSelectItem(row)}
                          className={`transition-colors cursor-pointer ${
                            isChecked
                              ? 'bg-amber-50/70'
                              : isSelected
                              ? 'bg-blue-50/80'
                              : 'hover:bg-slate-50/90'
                          }`}
                        >
                          <td
                            className="py-2.5 px-3 text-center border-r border-slate-200 align-top"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => onToggleCheck(row.id)}
                              aria-label={`Pilih ${row.kegiatan}`}
                              className="w-3.5 h-3.5 accent-[#0B2D5C] cursor-pointer mt-0.5"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-700 border-r border-slate-200 align-top">
                            {index + 1}.
                          </td>
                          <td className="py-2.5 px-3 text-slate-900 font-medium border-r border-slate-200 align-top leading-snug">
                            <div>{row.kegiatan}</div>
                            {(row.isPrioritas || row.isPrioritasBpbpk || row.isMpCk) && (
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold">
                                {row.isPrioritas && (
                                  <span className="text-amber-800 inline-flex items-center gap-1">
                                    <Star className="w-3 h-3 fill-amber-500 text-amber-600 shrink-0" />
                                    Prioritas {row.prioritasUrutan ?? ''} · {row.kabupatenKota}
                                  </span>
                                )}
                                {row.isPrioritasBpbpk && (
                                  <span className="text-emerald-800 inline-flex items-center gap-1">
                                    <Award className="w-3 h-3 text-emerald-700 shrink-0" />
                                    BPBPK NTB #{row.prioritasBpbpkUrutan ?? ''}
                                  </span>
                                )}
                                {row.isMpCk && (
                                  <span className="text-indigo-700 inline-flex items-center gap-1">
                                    <BookmarkCheck className="w-3 h-3 text-indigo-700 shrink-0" />
                                    MP-CK #{row.mpCkUrutan ?? ''}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800 border-r border-slate-200 align-top whitespace-nowrap">
                            {row.kabupatenKota}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 border-r border-slate-200 align-top">
                            {row.lokasi}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200 align-top">
                            {formatAngkaId(row.volume)}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-700 border-r border-slate-200 align-top">
                            {row.satuan || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 border-r border-slate-200 align-top">
                            {formatAlokasiRp1000(row.alokasiRp1000)}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-800 border-r border-slate-200 align-top">
                            {row.tahunPengusulan}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-center font-medium border-r border-slate-200 align-top ${
                              isStok
                                ? 'bg-yellow-300/75 text-slate-900'
                                : 'text-slate-800'
                            }`}
                          >
                            {row.statusUsulan}
                          </td>
                          <td
                            className="py-2.5 px-3 border-r border-slate-200 align-top"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isMapped ? (
                              <div className="space-y-1">
                                <div className="font-mono tabular-nums text-[11px] text-emerald-800 font-medium">
                                  {row.latitude?.toFixed(5)}, {row.longitude?.toFixed(5)}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onSelectItem(row)}
                                  className="text-[11px] text-[#0B2D5C] hover:underline font-medium"
                                >
                                  Lihat di Peta
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] text-slate-500">
                                  Belum dipetakan
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void onGeocodeItem(row)}
                                    disabled={isResolving}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0B2D5C] hover:underline disabled:opacity-50 whitespace-nowrap"
                                    title="Cari titik koordinat menggunakan Google Places API"
                                  >
                                    <MapPin className="w-3 h-3" />
                                    {isResolving ? 'Mencari...' : 'Cari Titik'}
                                  </button>
                                  <span className="text-slate-300">·</span>
                                  <button
                                    type="button"
                                    onClick={() => onPinOnMapForItem(row)}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline whitespace-nowrap"
                                    title="Klik langsung pada peta NTB untuk menetapkan titik"
                                  >
                                    <Crosshair className="w-3 h-3" />
                                    Pin Peta
                                  </button>
                                </div>
                              </div>
                            )}
                          </td>
                          <td
                            className="py-2.5 px-3 text-center align-top"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {confirmDeleteId === row.id ? (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    void onDeleteItem(row);
                                  }}
                                  className="px-2 py-1 text-[11px] font-medium bg-red-600 text-white rounded hover:bg-red-700"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 text-[11px] font-medium bg-slate-100 text-slate-700 rounded hover:bg-slate-200"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onEditItem(row)}
                                  className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded transition-colors"
                                  title="Edit usulan"
                                  aria-label="Edit usulan"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(row.id)}
                                  className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                                  title="Hapus usulan"
                                  aria-label="Hapus usulan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
