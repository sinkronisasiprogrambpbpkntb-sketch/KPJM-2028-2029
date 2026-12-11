import { Download, FileText, Printer, X } from 'lucide-react';
import { Fragment, useEffect, useState } from 'react';
import {
  formatPrintTimestamp,
  generateAndDownloadMenuPdf,
  getMpCkList,
  getPdfMenuMeta,
  getPrioritasBpbpkList,
  PDF_MENU_LIST,
  PdfMenuKey,
  PdfOrientation,
  PdfReportContext,
} from '../lib/pdfExport';
import {
  formatAlokasiRp1000,
  formatAngkaId,
  formatRupiahFullFromRp1000,
  formatSkorRc,
  KABUPATEN_KOTA_NTB,
  KATEGORI_LIST,
} from '../types/usulan';

interface PdfPreviewModalProps {
  initialMenu: PdfMenuKey;
  context: PdfReportContext;
  onClose: () => void;
  onDownloaded?: (filename: string) => void;
}

function getSumberLabel(sumber: string): string {
  if (sumber === 'places_api') return 'Google Places';
  if (sumber === 'peta_klik') return 'Pin Peta';
  if (sumber === 'manual') return 'Manual';
  return 'Belum Dipetakan';
}

export function PdfPreviewModal({
  initialMenu,
  context,
  onClose,
  onDownloaded,
}: PdfPreviewModalProps) {
  const [activeMenu, setActiveMenu] = useState<PdfMenuKey>(initialMenu);
  const [orientation, setOrientation] = useState<PdfOrientation>(
    getPdfMenuMeta(initialMenu).defaultOrientation
  );
  const [printedAt] = useState<string>(() => formatPrintTimestamp());

  useEffect(() => {
    setActiveMenu(initialMenu);
    setOrientation(getPdfMenuMeta(initialMenu).defaultOrientation);
  }, [initialMenu]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const meta = getPdfMenuMeta(activeMenu);

  const handleSelectMenu = (key: PdfMenuKey) => {
    setActiveMenu(key);
    setOrientation(getPdfMenuMeta(key).defaultOrientation);
  };

  const handleDownload = () => {
    const filename = generateAndDownloadMenuPdf(activeMenu, context, orientation);
    onDownloaded?.(filename);
  };

  const handlePrint = () => {
    window.print();
  };

  // Precompute view data per menu
  const mapItems =
    context.filteredMapItems ??
    context.items.filter((i) => i.latitude !== null && i.longitude !== null);
  const totalMappedAll = context.items.filter(
    (i) => i.latitude !== null && i.longitude !== null
  ).length;
  const totalUnmappedAll = context.items.length - totalMappedAll;
  const mapTotalAlokasi = mapItems.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);

  const tableRows = context.filteredTableItems ?? context.items;
  const tableTotalAlokasi = tableRows.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);

  const visibleKabList = context.visibleKabupatenList ?? [...KABUPATEN_KOTA_NTB];
  const kabPriorityItems = visibleKabList.flatMap((kab) =>
    context.items
      .filter((i) => i.kabupatenKota === kab && i.isPrioritas)
      .sort((a, b) => (a.prioritasUrutan ?? 99) - (b.prioritasUrutan ?? 99))
  );
  const kabTotalAlokasi = kabPriorityItems.reduce(
    (acc, r) => acc + (r.alokasiRp1000 ?? 0),
    0
  );

  const bpbpkList = getPrioritasBpbpkList(context.items);
  const bpbpkAlokasi = bpbpkList.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);
  const bpbpkWithRc = bpbpkList.filter(
    (r) => r.skorRc !== null && r.skorRc !== undefined
  );
  const bpbpkAvgRc =
    bpbpkWithRc.length > 0
      ? bpbpkWithRc.reduce((acc, r) => acc + (r.skorRc ?? 0), 0) / bpbpkWithRc.length
      : null;

  const mpCkList = getMpCkList(context.items);
  const mpCkAlokasi = mpCkList.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);
  const mpCkWithRc = mpCkList.filter(
    (r) => r.skorRc !== null && r.skorRc !== undefined
  );
  const mpCkAvgRc =
    mpCkWithRc.length > 0
      ? mpCkWithRc.reduce((acc, r) => acc + (r.skorRc ?? 0), 0) / mpCkWithRc.length
      : null;

  const formDraft = context.formDraft;
  const formKat = KATEGORI_LIST.find((k) => k.kode === (formDraft?.kategoriKode ?? 'A'));
  const formAlokasiNum = formDraft
    ? Number(formDraft.alokasiRp1000.replace(/[^\d]/g, ''))
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview PDF ${meta.shortLabel}`}
      className="fixed inset-0 z-50 bg-slate-900/65 overflow-y-auto print:static print:inset-auto print:bg-white print:overflow-visible"
    >
      <style>{`@media print { @page { size: A4 ${orientation}; margin: 12mm; } }`}</style>

      {/* Sticky Top Action Bar (hidden when printing) */}
      <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 shadow-sm print:hidden">
        <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[#0B2D5C] shrink-0" />
            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap">
              Preview PDF &amp; Cetak Dokumen
            </span>
          </div>

          {/* Menu Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto max-w-full">
            {PDF_MENU_LIST.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => handleSelectMenu(m.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  activeMenu === m.key
                    ? 'bg-white text-[#0B2D5C] shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.shortLabel}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Orientation Segmented Control */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setOrientation('landscape')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  orientation === 'landscape'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Landscape
              </button>
              <button
                type="button"
                onClick={() => setOrientation('portrait')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  orientation === 'portrait'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Portrait
              </button>
            </div>

            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PDF (.pdf)
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak (Print)
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
              aria-label="Tutup preview PDF"
            >
              <X className="w-4 h-4" />
              Tutup
            </button>
          </div>
        </div>
      </div>

      {/* Printable Paper Sheet */}
      <div className="p-4 sm:p-6 print:p-0">
        <article
          id="pdf-print-sheet"
          className={`bg-white mx-auto shadow-xl border border-slate-200 p-6 sm:p-8 text-slate-900 print:shadow-none print:border-0 print:p-0 print:max-w-none ${
            orientation === 'landscape' ? 'max-w-[1160px]' : 'max-w-[820px]'
          }`}
        >
          {/* Institutional Document Header */}
          <header className="pb-3 mb-4 border-b-2 border-[#0B2D5C]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
              <span>PEMERINTAH PROVINSI NUSA TENGGARA BARAT · KPJM NTB TA. 2028–2029</span>
              <span className="font-normal text-slate-500">Dicetak: {printedAt}</span>
            </div>
            <h1 className="mt-1.5 text-lg font-bold text-[#0B2D5C] tracking-tight">
              {meta.documentTitle}
            </h1>
            <p className="text-xs text-slate-600 mt-0.5">{meta.subtitle}</p>
            {context.userEmail && (
              <p className="text-[11px] text-slate-500 mt-1">
                Pengguna: {context.userEmail}
              </p>
            )}
          </header>

          {/* Menu-Specific Document Body */}
          {activeMenu === 'sebaran-lokasi' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {context.mapFilterLabel
                    ? `Filter Peta: ${context.mapFilterLabel}`
                    : 'Filter Peta: Semua Titik Terpetakan'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Ditampilkan:{' '}
                  <strong className="font-mono tabular-nums">{mapItems.length}</strong> titik
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Terpetakan:{' '}
                  <strong className="font-mono tabular-nums">{totalMappedAll}</strong> · Belum:{' '}
                  <strong className="font-mono tabular-nums">{totalUnmappedAll}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Alokasi:{' '}
                  <strong className="font-mono tabular-nums text-[#0B2D5C]">
                    {formatRupiahFullFromRp1000(mapTotalAlokasi)}
                  </strong>
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white">
                    <th className="py-2 px-2 border border-slate-300 text-center w-9">No</th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-24">Sektor</th>
                    <th className="py-2 px-2 border border-slate-300 text-left">
                      Kegiatan / KRO / RO / Usulan Program
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-32">
                      Kabupaten/Kota
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-36">Lokasi</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-20">Latitude</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-20">
                      Longitude
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-24">Sumber</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-28">
                      Alokasi (Rp.1000)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {mapItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-6 px-3 text-center text-slate-500 border border-slate-300"
                      >
                        Tidak ada titik koordinat yang cocok dengan filter peta saat ini.
                      </td>
                    </tr>
                  ) : (
                    mapItems.map((r, idx) => (
                      <tr key={r.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono tabular-nums">
                          {idx + 1}.
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300">
                          {r.kategoriKode}.{' '}
                          {r.kategoriKode === 'A'
                            ? 'Sanitasi'
                            : r.kategoriKode === 'B'
                            ? 'Air Minum'
                            : 'Kawasan'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 font-medium">
                          {r.kegiatan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300">{r.kabupatenKota}</td>
                        <td className="py-1.5 px-2 border border-slate-300">{r.lokasi}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {r.latitude !== null ? r.latitude.toFixed(5) : '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {r.longitude !== null ? r.longitude.toFixed(5) : '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300">
                          {getSumberLabel(r.koordinatSumber)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {formatAlokasiRp1000(r.alokasiRp1000)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeMenu === 'input-usulan' && (
            <div className="space-y-5">
              <div className="text-xs text-slate-700">
                {context.isEditingForm
                  ? 'Mode: Penyuntingan Data Usulan Terpilih'
                  : 'Mode: Isian / Draf Usulan Program Baru'}
              </div>

              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white">
                    <th className="py-2.5 px-3 border border-slate-300 text-left w-64">
                      Komponen Data Usulan
                    </th>
                    <th className="py-2.5 px-3 border border-slate-300 text-left">
                      Isian / Keterangan
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    [
                      'Kategori Program (Sektor)',
                      formKat ? `${formKat.kode}. ${formKat.nama}` : '—',
                    ],
                    ['Nomor Urut', formDraft?.noUrut || '—'],
                    [
                      'Tahun Pengusulan',
                      formDraft?.tahunPengusulan ? String(formDraft.tahunPengusulan) : '2028',
                    ],
                    ['Status Usulan', formDraft?.statusUsulan || 'Usulan Baru'],
                    [
                      'Kegiatan / KRO / RO / Usulan Program',
                      formDraft?.kegiatan || '(Belum diisi)',
                    ],
                    ['Kabupaten / Kota', formDraft?.kabupatenKota || '—'],
                    [
                      'Lokasi (Desa / Kelurahan / Kecamatan)',
                      formDraft?.lokasi || '(Belum diisi)',
                    ],
                    [
                      'Volume & Satuan',
                      formDraft?.volume
                        ? `${formDraft.volume} ${formDraft.satuan || ''}`.trim()
                        : '—',
                    ],
                    [
                      'Alokasi Anggaran (Rp.1000)',
                      formAlokasiNum > 0
                        ? `${formAlokasiNum.toLocaleString('id-ID')} (${formatRupiahFullFromRp1000(formAlokasiNum)})`
                        : '—',
                    ],
                    ['Skor RC (0–100)', formDraft?.skorRc ? formDraft.skorRc : '—'],
                    [
                      'Koordinat Lokasi (Latitude, Longitude)',
                      formDraft?.latitude && formDraft?.longitude
                        ? `${formDraft.latitude}, ${formDraft.longitude}`
                        : 'Belum ditentukan',
                    ],
                    [
                      'Sumber Koordinat',
                      getSumberLabel(formDraft?.koordinatSumber ?? 'belum_dipetakan'),
                    ],
                    ['Catatan Lokasi', formDraft?.catatanLokasi || '—'],
                  ].map(([label, val]) => (
                    <tr key={label}>
                      <td className="py-2.5 px-3 border border-slate-300 bg-slate-50 font-semibold text-slate-800">
                        {label}
                      </td>
                      <td className="py-2.5 px-3 border border-slate-300 text-slate-900">
                        {val}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeMenu === 'rekapitulasi-tabel' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>{context.tableFilterLabel || 'Filter Tabel: Semua Data Usulan'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Jumlah Usulan:{' '}
                  <strong className="font-mono tabular-nums">{tableRows.length}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Alokasi:{' '}
                  <strong className="font-mono tabular-nums text-[#0B2D5C]">
                    {formatRupiahFullFromRp1000(tableTotalAlokasi)}
                  </strong>
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white">
                    <th className="py-2 px-2 border border-slate-300 text-center w-9">No</th>
                    <th className="py-2 px-2 border border-slate-300 text-left">
                      Kegiatan/KRO/RO/Usulan Program
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-28">
                      Kabupaten/Kota
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-32">Lokasi</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-14">Vol.</th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-14">Satuan</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-24">
                      Alokasi (Rp.1000)
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-14">Tahun</th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-24">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tableRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-6 px-3 text-center text-slate-500 border border-slate-300"
                      >
                        Tidak ada data usulan yang cocok dengan filter tabel saat ini.
                      </td>
                    </tr>
                  ) : (
                    KATEGORI_LIST.map((kat) => {
                      const groupRows = tableRows.filter((r) => r.kategoriKode === kat.kode);
                      if (groupRows.length === 0) return null;
                      const sectorTotal = groupRows.reduce(
                        (acc, r) => acc + (r.alokasiRp1000 ?? 0),
                        0
                      );
                      return (
                        <Fragment key={kat.kode}>
                          <tr className="bg-[#0D3B75] text-white font-semibold">
                            <td className="py-1.5 px-2 border border-slate-300 text-center">
                              {kat.kode}.
                            </td>
                            <td colSpan={8} className="py-1.5 px-2 border border-slate-300">
                              {kat.nama} ({groupRows.length} usulan · Subtotal Rp.1000:{' '}
                              {formatAlokasiRp1000(sectorTotal)})
                            </td>
                          </tr>
                          {groupRows.map((r, idx) => (
                            <tr
                              key={r.id}
                              className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                            >
                              <td className="py-1.5 px-2 border border-slate-300 text-center font-mono tabular-nums">
                                {idx + 1}.
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 font-medium">
                                {r.kegiatan}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300">
                                {r.kabupatenKota}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300">{r.lokasi}</td>
                              <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                                {formatAngkaId(r.volume)}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-center">
                                {r.satuan || '—'}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                                {formatAlokasiRp1000(r.alokasiRp1000)}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-center font-mono tabular-nums">
                                {r.tahunPengusulan}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-center">
                                {r.statusUsulan}
                              </td>
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })
                  )}
                  {tableRows.length > 0 && (
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <td
                        colSpan={6}
                        className="py-2 px-2 border border-slate-300 text-right"
                      >
                        TOTAL KESELURUHAN ALOKASI (Rp.1000)
                      </td>
                      <td className="py-2 px-2 border border-slate-300 text-right font-mono tabular-nums">
                        {formatAlokasiRp1000(tableTotalAlokasi)}
                      </td>
                      <td colSpan={2} className="py-2 px-2 border border-slate-300 text-left">
                        {formatRupiahFullFromRp1000(tableTotalAlokasi)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeMenu === 'prioritas-kabkota' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {context.kabFilterLabel ||
                    `Cakupan Wilayah: ${visibleKabList.length} Kabupaten/Kota`}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Terisi:{' '}
                  <strong className="font-mono tabular-nums">
                    {kabPriorityItems.length} / {visibleKabList.length * 3}
                  </strong>{' '}
                  slot prioritas
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Alokasi:{' '}
                  <strong className="font-mono tabular-nums text-[#0B2D5C]">
                    {formatRupiahFullFromRp1000(kabTotalAlokasi)}
                  </strong>
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white">
                    <th className="py-2 px-2 border border-slate-300 text-center w-12">Slot</th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-12">Sektor</th>
                    <th className="py-2 px-2 border border-slate-300 text-left">
                      Kegiatan / KRO / RO / Usulan Program
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-32">Lokasi</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-24">Volume</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-26">
                      Alokasi (Rp.1000)
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-14">Tahun</th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-22">Status</th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-32">
                      Skor RC &amp; Lanjut
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleKabList.map((kab) => {
                    const list = context.items
                      .filter((i) => i.kabupatenKota === kab && i.isPrioritas)
                      .sort((a, b) => (a.prioritasUrutan ?? 99) - (b.prioritasUrutan ?? 99));
                    const kabTotal = list.reduce(
                      (acc, r) => acc + (r.alokasiRp1000 ?? 0),
                      0
                    );
                    return (
                      <Fragment key={kab}>
                        <tr className="bg-slate-100 font-bold text-[#0B2D5C]">
                          <td colSpan={9} className="py-1.5 px-2.5 border border-slate-300">
                            {kab} ({list.length}/3 Prioritas · Subtotal Rp.1000:{' '}
                            <span className="font-mono tabular-nums">
                              {formatAlokasiRp1000(kabTotal)}
                            </span>
                            )
                          </td>
                        </tr>
                        {[0, 1, 2].map((slotIdx) => {
                          const r = list[slotIdx];
                          if (!r) {
                            return (
                              <tr key={`${kab}-empty-${slotIdx}`} className="text-slate-400">
                                <td className="py-1.5 px-2 border border-slate-300 text-center font-mono">
                                  P{slotIdx + 1}
                                </td>
                                <td className="py-1.5 px-2 border border-slate-300 text-center">
                                  —
                                </td>
                                <td colSpan={7} className="py-1.5 px-2 border border-slate-300 italic">
                                  Slot prioritas {slotIdx + 1} belum dipilih
                                </td>
                              </tr>
                            );
                          }
                          const flags: string[] = [];
                          if (r.isPrioritasBpbpk)
                            flags.push(`BPBPK #${r.prioritasBpbpkUrutan ?? ''}`);
                          if (r.isPrioritasBpbpk && r.isMpCk)
                            flags.push(`MP-CK #${r.mpCkUrutan ?? ''}`);
                          return (
                            <tr key={r.id}>
                              <td className="py-1.5 px-2 border border-slate-300 text-center font-mono font-bold text-[#0B2D5C]">
                                P{slotIdx + 1}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-center">
                                {r.kategoriKode}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 font-medium">
                                {r.kegiatan}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300">{r.lokasi}</td>
                              <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                                {formatAngkaId(r.volume)} {r.satuan || ''}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                                {formatAlokasiRp1000(r.alokasiRp1000)}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-center font-mono tabular-nums">
                                {r.tahunPengusulan}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 text-center">
                                {r.statusUsulan}
                              </td>
                              <td className="py-1.5 px-2 border border-slate-300 font-mono tabular-nums">
                                {r.skorRc !== null && r.skorRc !== undefined
                                  ? formatSkorRc(r.skorRc)
                                  : '—'}
                                {flags.length > 0 ? ` · ${flags.join(', ')}` : ''}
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

          {activeMenu === 'prioritas-bpbpk' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Sumber Seleksi: 3 Usulan Prioritas Kabupaten/Kota</span>
                <span aria-hidden="true">·</span>
                <span>
                  Terpilih:{' '}
                  <strong className="font-mono tabular-nums">{bpbpkList.length} / 10</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Rata-rata Skor RC:{' '}
                  <strong className="font-mono tabular-nums text-emerald-700">
                    {bpbpkAvgRc !== null ? formatSkorRc(bpbpkAvgRc) : '—'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Alokasi:{' '}
                  <strong className="font-mono tabular-nums text-[#0B2D5C]">
                    {formatRupiahFullFromRp1000(bpbpkAlokasi)}
                  </strong>
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white">
                    <th className="py-2 px-2 border border-slate-300 text-center w-12">Rank</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-16">Skor RC</th>
                    <th className="py-2 px-2 border border-slate-300 text-left">
                      Kegiatan / KRO / RO / Usulan Program
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-28">
                      Kabupaten/Kota
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-32">Lokasi</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-22">Volume</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-26">
                      Alokasi (Rp.1000)
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-12">Tahun</th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-22">Status</th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-28">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 10 }, (_, idx) => {
                    const r = bpbpkList[idx];
                    if (!r) {
                      return (
                        <tr key={`bpbpk-empty-${idx + 1}`} className="text-slate-400">
                          <td className="py-2 px-2 border border-slate-300 text-center font-mono">
                            #{idx + 1}
                          </td>
                          <td className="py-2 px-2 border border-slate-300 text-right font-mono">
                            —
                          </td>
                          <td colSpan={8} className="py-2 px-2 border border-slate-300 italic">
                            Slot Prioritas BPBPK NTB #{idx + 1} belum dipilih
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={r.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono font-bold text-[#0B2D5C]">
                          #{idx + 1}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums font-semibold">
                          {r.skorRc !== null && r.skorRc !== undefined
                            ? formatSkorRc(r.skorRc)
                            : '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 font-medium">
                          {r.kegiatan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300">{r.kabupatenKota}</td>
                        <td className="py-1.5 px-2 border border-slate-300">{r.lokasi}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {formatAngkaId(r.volume)} {r.satuan || ''}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {formatAlokasiRp1000(r.alokasiRp1000)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono tabular-nums">
                          {r.tahunPengusulan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center">
                          {r.statusUsulan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-[10px]">
                          Prioritas {r.prioritasUrutan ?? ''}
                          {r.isMpCk ? ` · MP-CK #${r.mpCkUrutan ?? ''}` : ''}
                        </td>
                      </tr>
                    );
                  })}
                  {bpbpkList.length > 0 && (
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <td
                        colSpan={6}
                        className="py-2 px-2 border border-slate-300 text-right"
                      >
                        TOTAL ALOKASI 10 PRIORITAS BPBPK NTB (Rp.1000)
                      </td>
                      <td className="py-2 px-2 border border-slate-300 text-right font-mono tabular-nums">
                        {formatAlokasiRp1000(bpbpkAlokasi)}
                      </td>
                      <td colSpan={3} className="py-2 px-2 border border-slate-300">
                        {formatRupiahFullFromRp1000(bpbpkAlokasi)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeMenu === 'mp-ck' && (
            <div className="space-y-3">
              <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Sumber Seleksi: 10 Usulan Prioritas BPBPK NTB</span>
                <span aria-hidden="true">·</span>
                <span>
                  Terpilih:{' '}
                  <strong className="font-mono tabular-nums">{mpCkList.length} / 6</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Rata-rata Skor RC:{' '}
                  <strong className="font-mono tabular-nums text-indigo-700">
                    {mpCkAvgRc !== null ? formatSkorRc(mpCkAvgRc) : '—'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Total Alokasi:{' '}
                  <strong className="font-mono tabular-nums text-[#0B2D5C]">
                    {formatRupiahFullFromRp1000(mpCkAlokasi)}
                  </strong>
                </span>
              </div>

              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-indigo-700 text-white">
                    <th className="py-2 px-2 border border-slate-300 text-center w-12">Urut</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-16">Skor RC</th>
                    <th className="py-2 px-2 border border-slate-300 text-left">
                      Kegiatan / KRO / RO / Usulan Program
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-28">
                      Kabupaten/Kota
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-32">Lokasi</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-22">Volume</th>
                    <th className="py-2 px-2 border border-slate-300 text-right w-26">
                      Alokasi (Rp.1000)
                    </th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-12">Tahun</th>
                    <th className="py-2 px-2 border border-slate-300 text-center w-22">Status</th>
                    <th className="py-2 px-2 border border-slate-300 text-left w-28">
                      Asal Prioritas
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 6 }, (_, idx) => {
                    const r = mpCkList[idx];
                    if (!r) {
                      return (
                        <tr key={`mpck-empty-${idx + 1}`} className="text-slate-400">
                          <td className="py-2 px-2 border border-slate-300 text-center font-mono">
                            #{idx + 1}
                          </td>
                          <td className="py-2 px-2 border border-slate-300 text-right font-mono">
                            —
                          </td>
                          <td colSpan={8} className="py-2 px-2 border border-slate-300 italic">
                            Slot MP-CK #{idx + 1} belum dipilih
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={r.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono font-bold text-indigo-700">
                          #{idx + 1}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums font-semibold">
                          {r.skorRc !== null && r.skorRc !== undefined
                            ? formatSkorRc(r.skorRc)
                            : '—'}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 font-medium">
                          {r.kegiatan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300">{r.kabupatenKota}</td>
                        <td className="py-1.5 px-2 border border-slate-300">{r.lokasi}</td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {formatAngkaId(r.volume)} {r.satuan || ''}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-right font-mono tabular-nums">
                          {formatAlokasiRp1000(r.alokasiRp1000)}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center font-mono tabular-nums">
                          {r.tahunPengusulan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-center">
                          {r.statusUsulan}
                        </td>
                        <td className="py-1.5 px-2 border border-slate-300 text-[10px]">
                          P{r.prioritasUrutan ?? ''} · BPBPK #{r.prioritasBpbpkUrutan ?? ''}
                        </td>
                      </tr>
                    );
                  })}
                  {mpCkList.length > 0 && (
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <td
                        colSpan={6}
                        className="py-2 px-2 border border-slate-300 text-right"
                      >
                        TOTAL ALOKASI MP-CK 6 USULAN (Rp.1000)
                      </td>
                      <td className="py-2 px-2 border border-slate-300 text-right font-mono tabular-nums">
                        {formatAlokasiRp1000(mpCkAlokasi)}
                      </td>
                      <td colSpan={3} className="py-2 px-2 border border-slate-300">
                        {formatRupiahFullFromRp1000(mpCkAlokasi)}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Document Footer */}
          <footer className="mt-6 pt-3 border-t border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
            <span>KPJM Provinsi Nusa Tenggara Barat TA. 2028–2029 · {meta.shortLabel}</span>
            <span>Dokumen Rekapitulasi Infrastruktur Permukiman</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
