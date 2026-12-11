import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckSquare,
  Download,
  FileText,
  MapPin,
  Printer,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  FIELD_LIMITS,
  formatAlokasiRp1000,
  formatAngkaId,
  formatRupiahFullFromRp1000,
  KABUPATEN_KOTA_NTB,
  UsulanProgram,
} from '../types/usulan';

interface UsulanPrioritasPanelProps {
  items: UsulanProgram[];
  savingPrioritas: boolean;
  savingBpbpk: boolean;
  onRemovePrioritas: (item: UsulanProgram) => Promise<void>;
  onMovePrioritas: (
    kabupatenKota: string,
    itemId: string,
    direction: 'up' | 'down'
  ) => Promise<void>;
  onToggleBpbpk: (item: UsulanProgram) => Promise<void>;
  onUpdateSkorRc: (itemId: string, skorRc: number | null) => Promise<void>;
  onSelectItemForMap: (item: UsulanProgram) => void;
  onJumpToTableForKabupaten: (kabupatenKota: string) => void;
  onPreviewPdf?: (visibleKabupaten: string[], filterLabel: string) => void;
  onPrintPdf?: (visibleKabupaten: string[], filterLabel: string) => void;
}

function KabSkorRcInput({
  value,
  disabled,
  onSave,
}: {
  value: number | null | undefined;
  disabled?: boolean;
  onSave: (nextVal: number | null) => Promise<void>;
}) {
  const [draft, setDraft] = useState(
    value !== null && value !== undefined ? String(value) : ''
  );

  useEffect(() => {
    setDraft(value !== null && value !== undefined ? String(value) : '');
  }, [value]);

  const commit = () => {
    const trimmed = draft.trim().replace(',', '.');
    if (!trimmed) {
      if (value !== null && value !== undefined) {
        void onSave(null);
      }
      return;
    }
    const parsed = Number(trimmed);
    if (
      !Number.isFinite(parsed) ||
      parsed < FIELD_LIMITS.skorRcMin ||
      parsed > FIELD_LIMITS.skorRcMax
    ) {
      setDraft(value !== null && value !== undefined ? String(value) : '');
      return;
    }
    const rounded = Number(parsed.toFixed(2));
    if (rounded !== value) {
      void onSave(rounded);
    }
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          setDraft(value !== null && value !== undefined ? String(value) : '');
          e.currentTarget.blur();
        }
      }}
      placeholder="RC"
      aria-label="Skor RC (0 sampai 100)"
      title="Isi Skor RC (0–100) untuk seleksi 10 Prioritas BPBPK NTB"
      className="w-14 h-6 px-1.5 text-right text-[11px] font-mono tabular-nums bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
    />
  );
}

export function UsulanPrioritasPanel({
  items,
  savingPrioritas,
  savingBpbpk,
  onRemovePrioritas,
  onMovePrioritas,
  onToggleBpbpk,
  onUpdateSkorRc,
  onSelectItemForMap,
  onJumpToTableForKabupaten,
  onPreviewPdf,
  onPrintPdf,
}: UsulanPrioritasPanelProps) {
  const [filterMode, setFilterMode] = useState<'ALL' | 'FILLED' | 'INCOMPLETE'>('ALL');
  const [selectedKab, setSelectedKab] = useState<string>('ALL');

  const groupedByKab = useMemo(() => {
    const result: Record<string, UsulanProgram[]> = {};
    for (const kab of KABUPATEN_KOTA_NTB) {
      result[kab] = [];
    }
    for (const item of items) {
      if (!item.isPrioritas) continue;
      if (!result[item.kabupatenKota]) {
        result[item.kabupatenKota] = [];
      }
      result[item.kabupatenKota].push(item);
    }
    for (const kab of Object.keys(result)) {
      result[kab].sort((a, b) => {
        const orderA = a.prioritasUrutan ?? 99;
        const orderB = b.prioritasUrutan ?? 99;
        if (orderA !== orderB) return orderA - orderB;
        return a.kegiatan.localeCompare(b.kegiatan, 'id');
      });
    }
    return result;
  }, [items]);

  const allPriorityItems = useMemo(
    () =>
      KABUPATEN_KOTA_NTB.flatMap((kab) => groupedByKab[kab] ?? []),
    [groupedByKab]
  );

  const totalPriorityAlokasi = useMemo(
    () => allPriorityItems.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0),
    [allPriorityItems]
  );

  const visibleKabupaten = useMemo(() => {
    return KABUPATEN_KOTA_NTB.filter((kab) => {
      if (selectedKab !== 'ALL' && kab !== selectedKab) return false;
      const count = (groupedByKab[kab] ?? []).length;
      if (filterMode === 'FILLED' && count === 0) return false;
      if (filterMode === 'INCOMPLETE' && count >= 3) return false;
      return true;
    });
  }, [groupedByKab, filterMode, selectedKab]);

  const kabFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (selectedKab !== 'ALL') parts.push(selectedKab);
    if (filterMode === 'FILLED') parts.push('Sudah Terisi');
    if (filterMode === 'INCOMPLETE') parts.push('Belum Lengkap');
    return parts.length > 0
      ? `Filter Prioritas Kab/Kota: ${parts.join(' · ')}`
      : `Cakupan Wilayah: ${visibleKabupaten.length} Kabupaten/Kota`;
  }, [selectedKab, filterMode, visibleKabupaten.length]);

  const handleExportPrioritasCsv = () => {
    const headers = [
      'Kabupaten/Kota',
      'Prioritas Ke-',
      'Sektor',
      'Kegiatan/KRO/RO/Usulan Program',
      'Lokasi',
      'Vol.',
      'Satuan',
      'Alokasi (Rp.1000)',
      'Tahun Pengusulan',
      'Status Usulan',
      'Skor RC',
      'Prioritas BPBPK NTB',
      'Latitude',
      'Longitude',
    ];

    const escapeCsv = (v: string | number | null | undefined) => {
      if (v === null || v === undefined) return '""';
      return `"${String(v).replace(/"/g, '""')}"`;
    };

    const rows: string[] = [];
    for (const kab of KABUPATEN_KOTA_NTB) {
      const list = groupedByKab[kab] ?? [];
      list.forEach((r, idx) => {
        rows.push(
          [
            escapeCsv(kab),
            escapeCsv(`Prioritas ${r.prioritasUrutan ?? idx + 1}`),
            escapeCsv(`${r.kategoriKode}. ${r.kategoriNama}`),
            escapeCsv(r.kegiatan),
            escapeCsv(r.lokasi),
            escapeCsv(r.volume),
            escapeCsv(r.satuan),
            escapeCsv(r.alokasiRp1000),
            escapeCsv(r.tahunPengusulan),
            escapeCsv(r.statusUsulan),
            escapeCsv(r.skorRc ?? ''),
            escapeCsv(
              r.isPrioritasBpbpk
                ? `BPBPK NTB #${r.prioritasBpbpkUrutan ?? ''}`.trim()
                : ''
            ),
            escapeCsv(r.latitude),
            escapeCsv(r.longitude),
          ].join(',')
        );
      });
    }

    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', '3_usulan_prioritas_kab_kota_ntb.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="prioritas-kabkota"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Section Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            3 Usulan Prioritas Masing-Masing Kabupaten / Kota
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
            <span>
              <strong className="font-mono tabular-nums text-slate-900">
                {allPriorityItems.length} / {KABUPATEN_KOTA_NTB.length * 3}
              </strong>{' '}
              slot prioritas terisi
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total Alokasi Prioritas:{' '}
              <strong className="font-mono tabular-nums text-[#0B2D5C]">
                {formatRupiahFullFromRp1000(totalPriorityAlokasi)}
              </strong>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua (10)
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('FILLED')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'FILLED'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sudah Terisi
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('INCOMPLETE')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                filterMode === 'INCOMPLETE'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Belum Lengkap
            </button>
          </div>

          <select
            value={selectedKab}
            onChange={(e) => setSelectedKab(e.target.value)}
            className="h-8 px-2.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800"
          >
            <option value="ALL">Pilih Kab/Kota</option>
            {KABUPATEN_KOTA_NTB.map((kab) => (
              <option key={kab} value={kab}>
                {kab}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportPrioritasCsv}
            disabled={allPriorityItems.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV Prioritas
          </button>

          {onPreviewPdf && (
            <button
              type="button"
              onClick={() => onPreviewPdf(visibleKabupaten, kabFilterLabel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Preview dokumen PDF Prioritas Kab/Kota"
            >
              <FileText className="w-3.5 h-3.5" />
              Preview PDF
            </button>
          )}

          {onPrintPdf && (
            <button
              type="button"
              onClick={() => onPrintPdf(visibleKabupaten, kabFilterLabel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] transition-colors whitespace-nowrap shrink-0"
              title="Unduh / cetak dokumen PDF Prioritas Kab/Kota"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          )}
        </div>
      </div>

      {/* Kabupaten/Kota Priority Matrix */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
        {visibleKabupaten.map((kab) => {
          const list = groupedByKab[kab] ?? [];
          const totalKabAlokasi = list.reduce(
            (acc, r) => acc + (r.alokasiRp1000 ?? 0),
            0
          );
          const totalAvailableForKab = items.filter(
            (i) => i.kabupatenKota === kab
          ).length;

          return (
            <div
              key={kab}
              className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
            >
              {/* Kab Header */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{kab}</h3>
                  <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                    <span className="font-mono tabular-nums font-semibold text-[#0B2D5C]">
                      {list.length} / 3 Prioritas
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {totalAvailableForKab} total usulan
                    </span>
                    {totalKabAlokasi > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700">
                          {formatRupiahFullFromRp1000(totalKabAlokasi)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJumpToTableForKabupaten(kab)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0B2D5C] bg-white border border-slate-300 rounded hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  Pilih dari Tabel
                </button>
              </div>

              {/* 3 Priority Slots */}
              <div className="divide-y divide-slate-200 flex-1">
                {[0, 1, 2].map((slotIdx) => {
                  const row = list[slotIdx];
                  if (!row) {
                    return (
                      <div
                        key={slotIdx}
                        className="px-4 py-3 flex items-center justify-between gap-2 text-xs text-slate-400"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono tabular-nums font-semibold text-slate-400 w-6">
                            P{slotIdx + 1}
                          </span>
                          <span>
                            Slot prioritas {slotIdx + 1} belum dipilih — centang usulan di Tabel 1
                          </span>
                        </div>
                      </div>
                    );
                  }

                  const isMapped = row.latitude !== null && row.longitude !== null;

                  return (
                    <div
                      key={row.id}
                      className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="font-mono tabular-nums text-xs font-bold text-[#0B2D5C] pt-0.5 w-6 shrink-0">
                          P{slotIdx + 1}
                        </span>
                        <div className="min-w-0 space-y-1">
                          <div className="text-xs font-semibold text-slate-900 leading-snug">
                            {row.kegiatan}
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>Sektor {row.kategoriKode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{row.lokasi}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {formatAngkaId(row.volume)} {row.satuan || '—'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums font-medium text-slate-800">
                              Rp.1000: {formatAlokasiRp1000(row.alokasiRp1000)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              TA {row.tahunPengusulan}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{row.statusUsulan}</span>
                          </div>
                          <div className="pt-1 flex flex-wrap items-center gap-2">
                            <span className="text-[11px] text-slate-500">Skor RC:</span>
                            <KabSkorRcInput
                              value={row.skorRc}
                              disabled={savingBpbpk}
                              onSave={(val) => onUpdateSkorRc(row.id, val)}
                            />
                            <button
                              type="button"
                              disabled={savingBpbpk}
                              onClick={() => void onToggleBpbpk(row)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                                row.isPrioritasBpbpk
                                  ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                              title={
                                row.isPrioritasBpbpk
                                  ? 'Keluarkan dari 10 Prioritas BPBPK NTB'
                                  : 'Pilih ke 10 Prioritas BPBPK NTB'
                              }
                            >
                              <Award className="w-3 h-3" />
                              {row.isPrioritasBpbpk
                                ? `BPBPK #${row.prioritasBpbpkUrutan ?? ''}`
                                : '+ Prioritas BPBPK'}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isMapped && (
                          <button
                            type="button"
                            onClick={() => onSelectItemForMap(row)}
                            className="p-1 text-[#0B2D5C] hover:bg-slate-100 rounded transition-colors"
                            title="Lihat titik di peta"
                            aria-label="Lihat titik di peta"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingPrioritas || slotIdx === 0}
                          onClick={() => void onMovePrioritas(kab, row.id, 'up')}
                          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 transition-colors"
                          title="Naikkan urutan prioritas"
                          aria-label="Naikkan urutan prioritas"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={savingPrioritas || slotIdx === list.length - 1}
                          onClick={() => void onMovePrioritas(kab, row.id, 'down')}
                          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 transition-colors"
                          title="Turunkan urutan prioritas"
                          aria-label="Turunkan urutan prioritas"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={savingPrioritas}
                          onClick={() => void onRemovePrioritas(row)}
                          className="p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded disabled:opacity-30 transition-colors"
                          title="Keluarkan dari daftar 3 prioritas"
                          aria-label="Keluarkan dari daftar 3 prioritas"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
