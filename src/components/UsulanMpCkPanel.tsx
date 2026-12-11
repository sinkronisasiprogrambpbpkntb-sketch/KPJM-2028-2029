import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Award,
  BookmarkCheck,
  Download,
  FileText,
  MapPin,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  FIELD_LIMITS,
  formatAlokasiRp1000,
  formatAngkaId,
  formatRupiahFullFromRp1000,
  formatSkorRc,
  UsulanProgram,
} from '../types/usulan';

interface UsulanMpCkPanelProps {
  items: UsulanProgram[];
  savingMpCk: boolean;
  onAutoPickTop6MpCk: () => Promise<void>;
  onReorderMpCkByRc: () => Promise<void>;
  onAddSingleMpCk: (item: UsulanProgram) => Promise<void>;
  onRemoveMpCk: (item: UsulanProgram) => Promise<void>;
  onResetAllMpCk: () => Promise<void>;
  onMoveMpCk: (itemId: string, direction: 'up' | 'down') => Promise<void>;
  onUpdateSkorRc: (itemId: string, skorRc: number | null) => Promise<void>;
  onSelectItemForMap: (item: UsulanProgram) => void;
  onJumpToBpbpk: () => void;
  onPreviewPdf?: () => void;
  onPrintPdf?: () => void;
}

function InlineMpCkSkorRcInput({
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
      placeholder="0–100"
      title="Masukkan Skor RC (0–100), tekan Enter atau keluar kolom untuk menyimpan"
      className="w-16 h-7 px-2 text-right text-xs font-mono tabular-nums bg-white border border-slate-300 rounded text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
    />
  );
}

export function UsulanMpCkPanel({
  items,
  savingMpCk,
  onAutoPickTop6MpCk,
  onReorderMpCkByRc,
  onAddSingleMpCk,
  onRemoveMpCk,
  onResetAllMpCk,
  onMoveMpCk,
  onUpdateSkorRc,
  onSelectItemForMap,
  onJumpToBpbpk,
  onPreviewPdf,
  onPrintPdf,
}: UsulanMpCkPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const bpbpkPool = useMemo(
    () => items.filter((i) => i.isPrioritas && i.isPrioritasBpbpk),
    [items]
  );

  const selectedMpCk = useMemo(() => {
    return items
      .filter((i) => i.isPrioritas && i.isPrioritasBpbpk && i.isMpCk)
      .sort((a, b) => {
        const oa = a.mpCkUrutan ?? 99;
        const ob = b.mpCkUrutan ?? 99;
        if (oa !== ob) return oa - ob;
        const rcDiff = (b.skorRc ?? -1) - (a.skorRc ?? -1);
        if (rcDiff !== 0) return rcDiff;
        return a.kegiatan.localeCompare(b.kegiatan, 'id');
      });
  }, [items]);

  const scoredBpbpkCount = useMemo(
    () =>
      bpbpkPool.filter((i) => i.skorRc !== null && i.skorRc !== undefined)
        .length,
    [bpbpkPool]
  );

  const availableCandidates = useMemo(() => {
    return bpbpkPool
      .filter((i) => !i.isMpCk)
      .sort((a, b) => {
        const hasA = a.skorRc !== null && a.skorRc !== undefined;
        const hasB = b.skorRc !== null && b.skorRc !== undefined;
        if (hasA !== hasB) return hasB ? 1 : -1;

        const rcDiff = (b.skorRc ?? -1) - (a.skorRc ?? -1);
        if (rcDiff !== 0) return rcDiff;

        const oa = a.prioritasBpbpkUrutan ?? 99;
        const ob = b.prioritasBpbpkUrutan ?? 99;
        if (oa !== ob) return oa - ob;

        return a.kabupatenKota.localeCompare(b.kabupatenKota, 'id');
      });
  }, [bpbpkPool]);

  const summary = useMemo(() => {
    const totalAlokasi = selectedMpCk.reduce(
      (acc, r) => acc + (r.alokasiRp1000 ?? 0),
      0
    );
    const withRc = selectedMpCk.filter(
      (r) => r.skorRc !== null && r.skorRc !== undefined
    );
    const avgRc =
      withRc.length > 0
        ? withRc.reduce((acc, r) => acc + (r.skorRc ?? 0), 0) / withRc.length
        : null;
    const kabTercakup = new Set(selectedMpCk.map((r) => r.kabupatenKota)).size;
    return { totalAlokasi, avgRc, kabTercakup };
  }, [selectedMpCk]);

  const handleExportMpCkCsv = () => {
    const headers = [
      'Peringkat MP-CK',
      'Skor RC',
      'Sektor',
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
      'Latitude',
      'Longitude',
    ];

    const escapeCsv = (v: string | number | null | undefined) => {
      if (v === null || v === undefined) return '""';
      return `"${String(v).replace(/"/g, '""')}"`;
    };

    const rows = selectedMpCk.map((r, idx) =>
      [
        escapeCsv(`MP-CK #${r.mpCkUrutan ?? idx + 1}`),
        escapeCsv(r.skorRc ?? ''),
        escapeCsv(`${r.kategoriKode}. ${r.kategoriNama}`),
        escapeCsv(r.kegiatan),
        escapeCsv(r.kabupatenKota),
        escapeCsv(r.lokasi),
        escapeCsv(r.volume),
        escapeCsv(r.satuan),
        escapeCsv(r.alokasiRp1000),
        escapeCsv(r.tahunPengusulan),
        escapeCsv(r.statusUsulan),
        escapeCsv(r.isPrioritas ? `Prioritas ${r.prioritasUrutan ?? ''}`.trim() : ''),
        escapeCsv(
          r.isPrioritasBpbpk
            ? `Prioritas BPBPK #${r.prioritasBpbpkUrutan ?? ''}`.trim()
            : ''
        ),
        escapeCsv(r.latitude),
        escapeCsv(r.longitude),
      ].join(',')
    );

    const csvContent =
      '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'mp_ck_6_usulan_kpjm_ntb.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="mp-ck"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <BookmarkCheck className="w-4 h-4 text-indigo-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              MP-CK — 6 Usulan Program Terpilih
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              <strong className="font-mono tabular-nums text-slate-900">
                {selectedMpCk.length} / 6
              </strong>{' '}
              usulan terpilih
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Dari 10 Prioritas BPBPK NTB:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {bpbpkPool.length}
              </strong>{' '}
              (<span className="font-mono tabular-nums">{scoredBpbpkCount}</span> dinilai RC)
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Rata-rata Skor RC:{' '}
              <strong className="font-mono tabular-nums text-indigo-700">
                {summary.avgRc !== null ? formatSkorRc(summary.avgRc) : '—'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Total Alokasi:{' '}
              <strong className="font-mono tabular-nums text-[#0B2D5C]">
                {formatRupiahFullFromRp1000(summary.totalAlokasi)}
              </strong>
            </span>
            {selectedMpCk.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {summary.kabTercakup} Kab/Kota
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onAutoPickTop6MpCk()}
            disabled={savingMpCk || scoredBpbpkCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 rounded-md hover:bg-indigo-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            title="Otomatis pilih hingga 6 usulan dengan Skor RC tertinggi dari daftar 10 Prioritas BPBPK NTB"
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            Pilih Top 6 Skor RC
          </button>

          {selectedMpCk.length > 1 && (
            <button
              type="button"
              onClick={() => void onReorderMpCkByRc()}
              disabled={savingMpCk}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              title="Urutkan ulang peringkat 1–6 dari Skor RC tertinggi ke terendah"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              Urutkan Skor RC
            </button>
          )}

          <button
            type="button"
            onClick={handleExportMpCkCsv}
            disabled={selectedMpCk.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV MP-CK (6 Usulan)
          </button>

          {onPreviewPdf && (
            <button
              type="button"
              onClick={onPreviewPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Preview dokumen PDF MP-CK (6 Usulan)"
            >
              <FileText className="w-3.5 h-3.5" />
              Preview PDF
            </button>
          )}

          {onPrintPdf && (
            <button
              type="button"
              onClick={onPrintPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 rounded-md hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0"
              title="Unduh / cetak dokumen PDF MP-CK (6 Usulan)"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          )}

          {selectedMpCk.length > 0 &&
            (confirmReset ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={savingMpCk}
                  onClick={() => {
                    setConfirmReset(false);
                    void onResetAllMpCk();
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 whitespace-nowrap"
                >
                  Konfirmasi Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 whitespace-nowrap"
                >
                  Batal
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            ))}
        </div>
      </div>

      {/* Helper banner based on 10 Prioritas BPBPK NTB pool & RC scores */}
      {bpbpkPool.length === 0 ? (
        <div className="px-5 py-3 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
          <span>
            Pilihan <strong>MP-CK (6 Usulan)</strong> diambil dari daftar{' '}
            <strong>10 Usulan Prioritas BPBPK NTB</strong>. Pilih 10 Prioritas BPBPK NTB terlebih
            dahulu.
          </span>
          <button
            type="button"
            onClick={onJumpToBpbpk}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B2D5C] hover:underline whitespace-nowrap shrink-0"
          >
            <Award className="w-3.5 h-3.5" />
            Pilih 10 Prioritas BPBPK NTB
          </button>
        </div>
      ) : scoredBpbpkCount === 0 ? (
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
          <span>
            Terdapat <strong className="font-mono tabular-nums">{bpbpkPool.length}</strong> usulan
            10 Prioritas BPBPK NTB, namun belum memiliki <strong>Skor RC (0–100)</strong>. Isi Skor
            RC pada kandidat di bawah atau pada bagian <strong>Prioritas BPBPK NTB</strong>, lalu
            klik <strong>Pilih Top 6 Skor RC</strong>.
          </span>
          <button
            type="button"
            onClick={onJumpToBpbpk}
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-800 hover:underline whitespace-nowrap shrink-0"
          >
            <Award className="w-3.5 h-3.5" />
            Buka Prioritas BPBPK NTB
          </button>
        </div>
      ) : null}

      {/* Ranked 6 MP-CK Slots */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
              <th className="py-2.5 px-3 font-semibold text-center w-20 border-r border-slate-200">
                Urutan
              </th>
              <th className="py-2.5 px-3 font-semibold text-right w-24 border-r border-slate-200">
                Skor RC
              </th>
              <th className="py-2.5 px-3 font-semibold min-w-[260px] border-r border-slate-200">
                Kegiatan / KRO / RO / Usulan Program
              </th>
              <th className="py-2.5 px-3 font-semibold min-w-[140px] border-r border-slate-200">
                Kabupaten/Kota
              </th>
              <th className="py-2.5 px-3 font-semibold min-w-[160px] border-r border-slate-200">
                Lokasi
              </th>
              <th className="py-2.5 px-3 font-semibold text-right w-24 border-r border-slate-200">
                Vol.
              </th>
              <th className="py-2.5 px-3 font-semibold text-right w-32 border-r border-slate-200">
                Alokasi (Rp.1000)
              </th>
              <th className="py-2.5 px-3 font-semibold text-center w-16 border-r border-slate-200">
                Tahun
              </th>
              <th className="py-2.5 px-3 font-semibold text-center w-28">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {Array.from({ length: 6 }, (_, idx) => {
              const row = selectedMpCk[idx];
              if (!row) {
                return (
                  <tr
                    key={`empty-mpck-slot-${idx + 1}`}
                    className="bg-slate-50/40 text-slate-400"
                  >
                    <td className="py-2.5 px-3 text-center font-mono tabular-nums font-semibold border-r border-slate-200">
                      #{idx + 1}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums border-r border-slate-200">
                      —
                    </td>
                    <td colSpan={7} className="py-2.5 px-3 text-xs">
                      Slot MP-CK #{idx + 1} belum dipilih — pilih dari daftar 10 Prioritas BPBPK NTB di bawah atau klik &ldquo;Pilih Top 6 Skor RC&rdquo;.
                    </td>
                  </tr>
                );
              }

              const isMapped = row.latitude !== null && row.longitude !== null;

              return (
                <tr key={row.id} className="hover:bg-slate-50/90 transition-colors">
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums font-bold text-indigo-700 border-r border-slate-200 align-top">
                    #{idx + 1}
                  </td>
                  <td className="py-2 px-3 text-right border-r border-slate-200 align-top">
                    <InlineMpCkSkorRcInput
                      value={row.skorRc}
                      disabled={savingMpCk}
                      onSave={(val) => onUpdateSkorRc(row.id, val)}
                    />
                  </td>
                  <td className="py-2.5 px-3 text-slate-900 font-medium border-r border-slate-200 align-top leading-snug">
                    <div>{row.kegiatan}</div>
                    <div className="mt-1 text-[11px] font-normal text-slate-500 flex flex-wrap items-center gap-2">
                      <span>Sektor {row.kategoriKode}</span>
                      <span>·</span>
                      <span>{row.statusUsulan}</span>
                      {row.isPrioritas && (
                        <>
                          <span>·</span>
                          <span className="text-amber-700 font-medium">
                            Prioritas {row.prioritasUrutan ?? ''} Kab/Kota
                          </span>
                        </>
                      )}
                      {row.isPrioritasBpbpk && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700 font-medium">
                            BPBPK #{row.prioritasBpbpkUrutan ?? ''}
                          </span>
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-800 border-r border-slate-200 align-top whitespace-nowrap">
                    {row.kabupatenKota}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700 border-r border-slate-200 align-top">
                    {row.lokasi}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 border-r border-slate-200 align-top whitespace-nowrap">
                    {formatAngkaId(row.volume)} {row.satuan || ''}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 border-r border-slate-200 align-top">
                    {formatAlokasiRp1000(row.alokasiRp1000)}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-800 border-r border-slate-200 align-top">
                    {row.tahunPengusulan}
                  </td>
                  <td className="py-2.5 px-3 text-center align-top">
                    <div className="flex items-center justify-center gap-1">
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
                        disabled={savingMpCk || idx === 0}
                        onClick={() => void onMoveMpCk(row.id, 'up')}
                        className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 transition-colors"
                        title="Naikkan urutan"
                        aria-label="Naikkan urutan"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={savingMpCk || idx === selectedMpCk.length - 1}
                        onClick={() => void onMoveMpCk(row.id, 'down')}
                        className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded disabled:opacity-30 transition-colors"
                        title="Turunkan urutan"
                        aria-label="Turunkan urutan"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={savingMpCk}
                        onClick={() => void onRemoveMpCk(row)}
                        className="p-1 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded disabled:opacity-30 transition-colors"
                        title="Keluarkan dari MP-CK (6 Usulan)"
                        aria-label="Keluarkan dari MP-CK (6 Usulan)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Candidate Pool: ONLY items from 10 Prioritas BPBPK NTB */}
      {availableCandidates.length > 0 && selectedMpCk.length < 6 && (
        <div className="px-5 py-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-900">
              Kandidat dari 10 Prioritas BPBPK NTB (Sisa{' '}
              <span className="font-mono tabular-nums">{6 - selectedMpCk.length}</span> slot MP-CK)
            </h3>
            <span className="text-[11px] text-slate-500">
              Isi Skor RC lalu klik &ldquo;Pilih&rdquo; untuk memasukkan ke daftar MP-CK (6 Usulan)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {availableCandidates.slice(0, 12).map((cand) => (
              <div
                key={cand.id}
                className="px-3 py-2 bg-white border border-slate-200 rounded-md flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 truncate">
                    {cand.kegiatan}
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                    <span className="font-medium text-slate-700">{cand.kabupatenKota}</span>
                    {cand.isPrioritasBpbpk && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-emerald-700">
                          BPBPK #{cand.prioritasBpbpkUrutan ?? ''}
                        </span>
                      </>
                    )}
                    {cand.isPrioritas && !cand.isPrioritasBpbpk && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-amber-800">
                          P{cand.prioritasUrutan ?? ''} Kab/Kota
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      Rp.1000: {formatAlokasiRp1000(cand.alokasiRp1000)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <InlineMpCkSkorRcInput
                    value={cand.skorRc}
                    disabled={savingMpCk}
                    onSave={(val) => onUpdateSkorRc(cand.id, val)}
                  />
                  <button
                    type="button"
                    disabled={savingMpCk}
                    onClick={() => void onAddSingleMpCk(cand)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    Pilih
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
