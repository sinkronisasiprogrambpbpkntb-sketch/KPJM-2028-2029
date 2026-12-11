import jsPDF from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import {
  formatAlokasiRp1000,
  formatAngkaId,
  formatRupiahFullFromRp1000,
  formatSkorRc,
  KABUPATEN_KOTA_NTB,
  KATEGORI_LIST,
  UsulanFormValues,
  UsulanProgram,
} from '../types/usulan';

export type PdfMenuKey =
  | 'sebaran-lokasi'
  | 'input-usulan'
  | 'rekapitulasi-tabel'
  | 'prioritas-kabkota'
  | 'prioritas-bpbpk'
  | 'mp-ck';

export type PdfOrientation = 'landscape' | 'portrait';

export interface PdfReportContext {
  items: UsulanProgram[];
  filteredTableItems?: UsulanProgram[];
  tableFilterLabel?: string;
  filteredMapItems?: UsulanProgram[];
  mapFilterLabel?: string;
  formDraft?: UsulanFormValues;
  isEditingForm?: boolean;
  visibleKabupatenList?: string[];
  kabFilterLabel?: string;
  userEmail?: string | null;
}

export interface PdfMenuMeta {
  key: PdfMenuKey;
  shortLabel: string;
  documentTitle: string;
  subtitle: string;
  filename: string;
  defaultOrientation: PdfOrientation;
}

export const PDF_MENU_LIST: PdfMenuMeta[] = [
  {
    key: 'sebaran-lokasi',
    shortLabel: 'Sebaran Lokasi',
    documentTitle: 'REKAPITULASI SEBARAN TITIK LOKASI USULAN PROGRAM',
    subtitle: 'KPJM Provinsi NTB TA. 2028–2029 · Koordinat Geografis & Status Pemetaan',
    filename: 'sebaran_lokasi_kpjm_ntb_2028_2029.pdf',
    defaultOrientation: 'landscape',
  },
  {
    key: 'input-usulan',
    shortLabel: 'Input Usulan',
    documentTitle: 'LEMBAR ISIAN DATA USULAN PROGRAM',
    subtitle: 'Formulir Terstruktur Tabel 1 KPJM Provinsi NTB TA. 2028–2029',
    filename: 'lembar_input_usulan_kpjm_ntb.pdf',
    defaultOrientation: 'portrait',
  },
  {
    key: 'rekapitulasi-tabel',
    shortLabel: 'Tabel Rekapitulasi',
    documentTitle: 'TABEL 1. REKAPITULASI USULAN PROGRAM TA. 2028–2029',
    subtitle: 'Rekapitulasi Infrastruktur Permukiman Provinsi Nusa Tenggara Barat',
    filename: 'tabel_1_rekapitulasi_usulan_kpjm_ntb_2028_2029.pdf',
    defaultOrientation: 'landscape',
  },
  {
    key: 'prioritas-kabkota',
    shortLabel: 'Prioritas Kab/Kota',
    documentTitle: 'DAFTAR 3 USULAN PRIORITAS MASING-MASING KABUPATEN / KOTA',
    subtitle: 'KPJM Provinsi NTB TA. 2028–2029 · Seleksi Prioritas Wilayah (Maks. 3 per Kab/Kota)',
    filename: '3_usulan_prioritas_kab_kota_ntb.pdf',
    defaultOrientation: 'landscape',
  },
  {
    key: 'prioritas-bpbpk',
    shortLabel: 'Prioritas BPBPK NTB',
    documentTitle: '10 USULAN PRIORITAS BPBPK NTB BERDASARKAN SKOR RC',
    subtitle: 'Seleksi Prioritas Provinsi NTB dari Daftar Prioritas Kabupaten/Kota',
    filename: '10_usulan_prioritas_bpbpk_ntb_skor_rc.pdf',
    defaultOrientation: 'landscape',
  },
  {
    key: 'mp-ck',
    shortLabel: 'MP-CK (6 Usulan)',
    documentTitle: 'MP-CK — 6 USULAN PROGRAM TERPILIH',
    subtitle: 'Major Project Cipta Karya Provinsi NTB dari Daftar 10 Prioritas BPBPK NTB',
    filename: 'mp_ck_6_usulan_kpjm_ntb.pdf',
    defaultOrientation: 'landscape',
  },
];

export function getPdfMenuMeta(key: PdfMenuKey): PdfMenuMeta {
  return PDF_MENU_LIST.find((m) => m.key === key) ?? PDF_MENU_LIST[2];
}

export function formatPrintTimestamp(): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function getSumberKoordinatLabel(sumber: string): string {
  if (sumber === 'places_api') return 'Google Places';
  if (sumber === 'peta_klik') return 'Pin Peta';
  if (sumber === 'manual') return 'Manual';
  return 'Belum Dipetakan';
}

function formatRcLabel(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return formatSkorRc(val);
}

export function getPrioritasBpbpkList(items: UsulanProgram[]): UsulanProgram[] {
  return items
    .filter((i) => i.isPrioritas && i.isPrioritasBpbpk)
    .sort((a, b) => {
      const oa = a.prioritasBpbpkUrutan ?? 99;
      const ob = b.prioritasBpbpkUrutan ?? 99;
      if (oa !== ob) return oa - ob;
      const rcDiff = (b.skorRc ?? -1) - (a.skorRc ?? -1);
      if (rcDiff !== 0) return rcDiff;
      return a.kegiatan.localeCompare(b.kegiatan, 'id');
    });
}

export function getMpCkList(items: UsulanProgram[]): UsulanProgram[] {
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
}

function drawDocumentHeader(
  doc: jsPDF,
  meta: PdfMenuMeta,
  printedAt: string,
  filterInfo: string,
  summaryText: string,
  userEmail?: string | null
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('PEMERINTAH PROVINSI NUSA TENGGARA BARAT · KPJM NTB TA. 2028–2029', marginX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Dicetak: ${printedAt}`, pageWidth - marginX, 12, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(11, 45, 92);
  doc.text(meta.documentTitle, marginX, 18.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(meta.subtitle, marginX, 23.5);

  doc.setDrawColor(11, 45, 92);
  doc.setLineWidth(0.5);
  doc.line(marginX, 26, pageWidth - marginX, 26);

  let y = 30.5;
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  if (filterInfo) {
    doc.text(filterInfo, marginX, y);
    y += 4.2;
  }
  if (summaryText) {
    doc.setFont('helvetica', 'bold');
    doc.text(summaryText, marginX, y);
    y += 4.2;
  }
  if (userEmail) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Pengguna: ${userEmail}`, marginX, y);
    y += 3.5;
  }

  return y + 1.5;
}

function addPageFooters(doc: jsPDF, meta: PdfMenuMeta): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`KPJM NTB 2028–2029 · ${meta.shortLabel}`, 12, pageHeight - 7);
    doc.text(`Halaman ${i} dari ${totalPages}`, pageWidth - 12, pageHeight - 7, {
      align: 'right',
    });
  }
}

export function generateAndDownloadMenuPdf(
  menuKey: PdfMenuKey,
  ctx: PdfReportContext,
  orientationOverride?: PdfOrientation
): string {
  const meta = getPdfMenuMeta(menuKey);
  const orientation = orientationOverride ?? meta.defaultOrientation;
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
  });

  const printedAt = formatPrintTimestamp();
  const marginX = 12;

  if (menuKey === 'sebaran-lokasi') {
    const mapped = (
      ctx.filteredMapItems ??
      ctx.items.filter((i) => i.latitude !== null && i.longitude !== null)
    ).slice();
    const totalMappedAll = ctx.items.filter(
      (i) => i.latitude !== null && i.longitude !== null
    ).length;
    const totalUnmappedAll = ctx.items.length - totalMappedAll;
    const totalAlokasi = mapped.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);

    const startY = drawDocumentHeader(
      doc,
      meta,
      printedAt,
      ctx.mapFilterLabel ? `Filter Peta: ${ctx.mapFilterLabel}` : 'Filter Peta: Semua Titik Terpetakan',
      `Ditampilkan: ${mapped.length} titik · Total Terpetakan: ${totalMappedAll} · Belum Dipetakan: ${totalUnmappedAll} · Alokasi: ${formatRupiahFullFromRp1000(totalAlokasi)}`,
      ctx.userEmail
    );

    const body: RowInput[] =
      mapped.length === 0
        ? [
            [
              {
                content: 'Tidak ada titik koordinat yang cocok dengan filter peta saat ini.',
                colSpan: 9,
                styles: { halign: 'center', textColor: [100, 116, 139] },
              },
            ],
          ]
        : mapped.map((r, idx) => [
            `${idx + 1}.`,
            `${r.kategoriKode}. ${r.kategoriKode === 'A' ? 'Sanitasi' : r.kategoriKode === 'B' ? 'Air Minum' : 'Kawasan'}`,
            r.kegiatan,
            r.kabupatenKota,
            r.lokasi,
            r.latitude !== null ? r.latitude.toFixed(5) : '—',
            r.longitude !== null ? r.longitude.toFixed(5) : '—',
            getSumberKoordinatLabel(r.koordinatSumber),
            formatAlokasiRp1000(r.alokasiRp1000),
          ]);

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [
        [
          'No',
          'Sektor',
          'Kegiatan / KRO / RO / Usulan Program',
          'Kabupaten/Kota',
          'Lokasi',
          'Latitude',
          'Longitude',
          'Sumber',
          'Alokasi (Rp.1000)',
        ],
      ],
      body,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 45, 92], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        1: { cellWidth: 24 },
        5: { halign: 'right', cellWidth: 20 },
        6: { halign: 'right', cellWidth: 21 },
        7: { cellWidth: 22 },
        8: { halign: 'right', cellWidth: 28 },
      },
    });
  } else if (menuKey === 'input-usulan') {
    const form = ctx.formDraft;
    const katObj = KATEGORI_LIST.find((k) => k.kode === (form?.kategoriKode ?? 'A'));
    const alokasiNum = form ? Number(form.alokasiRp1000.replace(/[^\d]/g, '')) : 0;

    const startY = drawDocumentHeader(
      doc,
      meta,
      printedAt,
      ctx.isEditingForm
        ? 'Mode: Penyuntingan Data Usulan Terpilih'
        : 'Mode: Isian / Draf Usulan Program Baru',
      'Format Isian Resmi Tabel 1 KPJM NTB TA. 2028–2029',
      ctx.userEmail
    );

    const rows: RowInput[] = [
      ['Kategori Program (Sektor)', katObj ? `${katObj.kode}. ${katObj.nama}` : '—'],
      ['Nomor Urut', form?.noUrut || '—'],
      ['Tahun Pengusulan', form?.tahunPengusulan ? String(form.tahunPengusulan) : '2028'],
      ['Status Usulan', form?.statusUsulan || 'Usulan Baru'],
      ['Kegiatan / KRO / RO / Usulan Program', form?.kegiatan || '(Belum diisi)'],
      ['Kabupaten / Kota', form?.kabupatenKota || '—'],
      ['Lokasi (Desa / Kelurahan / Kecamatan)', form?.lokasi || '(Belum diisi)'],
      [
        'Volume & Satuan',
        form?.volume ? `${form.volume} ${form.satuan || ''}`.trim() : '—',
      ],
      [
        'Alokasi Anggaran (Rp.1000)',
        alokasiNum > 0
          ? `${alokasiNum.toLocaleString('id-ID')} (${formatRupiahFullFromRp1000(alokasiNum)})`
          : '—',
      ],
      ['Skor RC (0–100)', form?.skorRc ? form.skorRc : '—'],
      [
        'Koordinat Lokasi (Lat, Lng)',
        form?.latitude && form?.longitude
          ? `${form.latitude}, ${form.longitude}`
          : 'Belum ditentukan',
      ],
      ['Sumber Koordinat', getSumberKoordinatLabel(form?.koordinatSumber ?? 'belum_dipetakan')],
      ['Catatan Lokasi', form?.catatanLokasi || '—'],
    ];

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 20 },
      head: [['Komponen Data Usulan', 'Isian / Keterangan']],
      body: rows,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 45, 92], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { fontStyle: 'bold', cellWidth: 68, fillColor: [248, 250, 252] },
      },
    });
  } else if (menuKey === 'rekapitulasi-tabel') {
    const rowsData = ctx.filteredTableItems ?? ctx.items;
    const grandTotal = rowsData.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);

    const startY = drawDocumentHeader(
      doc,
      meta,
      printedAt,
      ctx.tableFilterLabel || 'Filter Tabel: Semua Data Usulan',
      `Jumlah Usulan: ${rowsData.length} · Total Alokasi: ${formatRupiahFullFromRp1000(grandTotal)}`,
      ctx.userEmail
    );

    const body: RowInput[] = [];
    for (const kat of KATEGORI_LIST) {
      const groupRows = rowsData.filter((r) => r.kategoriKode === kat.kode);
      if (groupRows.length === 0) continue;

      const sectorTotal = groupRows.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);
      body.push([
        {
          content: `${kat.kode}.`,
          styles: {
            fillColor: [13, 59, 117],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
            halign: 'center',
          },
        },
        {
          content: `${kat.nama} (${groupRows.length} usulan · Subtotal Rp.1000: ${formatAlokasiRp1000(sectorTotal)})`,
          colSpan: 8,
          styles: {
            fillColor: [13, 59, 117],
            textColor: [255, 255, 255],
            fontStyle: 'bold',
          },
        },
      ]);

      groupRows.forEach((r, idx) => {
        body.push([
          `${idx + 1}.`,
          r.kegiatan,
          r.kabupatenKota,
          r.lokasi,
          formatAngkaId(r.volume),
          r.satuan || '—',
          formatAlokasiRp1000(r.alokasiRp1000),
          String(r.tahunPengusulan),
          r.statusUsulan,
        ]);
      });
    }

    if (rowsData.length > 0) {
      body.push([
        {
          content: 'TOTAL KESELURUHAN ALOKASI (Rp.1000)',
          colSpan: 6,
          styles: {
            fillColor: [241, 245, 249],
            fontStyle: 'bold',
            halign: 'right',
          },
        },
        {
          content: formatAlokasiRp1000(grandTotal),
          styles: {
            fillColor: [241, 245, 249],
            fontStyle: 'bold',
            halign: 'right',
          },
        },
        {
          content: formatRupiahFullFromRp1000(grandTotal),
          colSpan: 2,
          styles: {
            fillColor: [241, 245, 249],
            fontStyle: 'bold',
            halign: 'left',
          },
        },
      ]);
    }

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [
        [
          'No',
          'Kegiatan/KRO/RO/Usulan Program',
          'Kabupaten/Kota',
          'Lokasi',
          'Vol.',
          'Satuan',
          'Alokasi (Rp.1000)',
          'Tahun',
          'Status Usulan',
        ],
      ],
      body,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 45, 92], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        2: { cellWidth: 28 },
        4: { halign: 'right', cellWidth: 16 },
        5: { halign: 'center', cellWidth: 16 },
        6: { halign: 'right', cellWidth: 26 },
        7: { halign: 'center', cellWidth: 14 },
        8: { halign: 'center', cellWidth: 24 },
      },
    });
  } else if (menuKey === 'prioritas-kabkota') {
    const kabList = ctx.visibleKabupatenList ?? [...KABUPATEN_KOTA_NTB];
    const allKabItems = kabList.flatMap((kab) =>
      ctx.items
        .filter((i) => i.kabupatenKota === kab && i.isPrioritas)
        .sort((a, b) => (a.prioritasUrutan ?? 99) - (b.prioritasUrutan ?? 99))
    );
    const totalAlokasi = allKabItems.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);

    const startY = drawDocumentHeader(
      doc,
      meta,
      printedAt,
      ctx.kabFilterLabel || `Cakupan Wilayah: ${kabList.length} Kabupaten/Kota`,
      `Terisi: ${allKabItems.length} / ${kabList.length * 3} slot prioritas · Total Alokasi: ${formatRupiahFullFromRp1000(totalAlokasi)}`,
      ctx.userEmail
    );

    const body: RowInput[] = [];
    for (const kab of kabList) {
      const list = ctx.items
        .filter((i) => i.kabupatenKota === kab && i.isPrioritas)
        .sort((a, b) => (a.prioritasUrutan ?? 99) - (b.prioritasUrutan ?? 99));
      const kabTotal = list.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);

      body.push([
        {
          content: `${kab} (${list.length}/3 Prioritas · Subtotal Rp.1000: ${formatAlokasiRp1000(kabTotal)})`,
          colSpan: 9,
          styles: {
            fillColor: [241, 245, 249],
            textColor: [11, 45, 92],
            fontStyle: 'bold',
          },
        },
      ]);

      for (let slot = 0; slot < 3; slot++) {
        const r = list[slot];
        if (!r) {
          body.push([
            `P${slot + 1}`,
            '—',
            {
              content: `Slot prioritas ${slot + 1} belum dipilih`,
              colSpan: 7,
              styles: { textColor: [148, 163, 184], fontStyle: 'italic' },
            },
          ]);
        } else {
          const flags: string[] = [];
          if (r.isPrioritasBpbpk) flags.push(`BPBPK #${r.prioritasBpbpkUrutan ?? ''}`);
          if (r.isPrioritasBpbpk && r.isMpCk) flags.push(`MP-CK #${r.mpCkUrutan ?? ''}`);
          body.push([
            `P${slot + 1}`,
            r.kategoriKode,
            r.kegiatan,
            r.lokasi,
            `${formatAngkaId(r.volume)} ${r.satuan || ''}`.trim(),
            formatAlokasiRp1000(r.alokasiRp1000),
            String(r.tahunPengusulan),
            r.statusUsulan,
            `${formatRcLabel(r.skorRc)}${flags.length ? ` · ${flags.join(', ')}` : ''}`,
          ]);
        }
      }
    }

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [
        [
          'Slot',
          'Sektor',
          'Kegiatan / KRO / RO / Usulan Program',
          'Lokasi',
          'Volume',
          'Alokasi (Rp.1000)',
          'Tahun',
          'Status',
          'Skor RC & Status Lanjut',
        ],
      ],
      body,
      theme: 'grid',
      styles: { fontSize: 7.2, cellPadding: 1.9, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 45, 92], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { halign: 'center', cellWidth: 11, fontStyle: 'bold' },
        1: { halign: 'center', cellWidth: 13 },
        4: { halign: 'right', cellWidth: 22 },
        5: { halign: 'right', cellWidth: 26 },
        6: { halign: 'center', cellWidth: 13 },
        7: { halign: 'center', cellWidth: 22 },
        8: { cellWidth: 34 },
      },
    });
  } else if (menuKey === 'prioritas-bpbpk') {
    const selected = getPrioritasBpbpkList(ctx.items);
    const totalAlokasi = selected.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);
    const withRc = selected.filter((r) => r.skorRc !== null && r.skorRc !== undefined);
    const avgRc =
      withRc.length > 0
        ? withRc.reduce((acc, r) => acc + (r.skorRc ?? 0), 0) / withRc.length
        : null;

    const startY = drawDocumentHeader(
      doc,
      meta,
      printedAt,
      'Sumber Seleksi: Daftar 3 Usulan Prioritas Kabupaten/Kota Se-NTB',
      `Terpilih: ${selected.length} / 10 · Rata-rata Skor RC: ${avgRc !== null ? formatSkorRc(avgRc) : '—'} · Total Alokasi: ${formatRupiahFullFromRp1000(totalAlokasi)}`,
      ctx.userEmail
    );

    const body: RowInput[] = Array.from({ length: 10 }, (_, idx) => {
      const r = selected[idx];
      if (!r) {
        return [
          `#${idx + 1}`,
          '—',
          {
            content: `Slot Prioritas BPBPK NTB #${idx + 1} belum dipilih`,
            colSpan: 8,
            styles: { textColor: [148, 163, 184], fontStyle: 'italic' },
          },
        ];
      }
      return [
        `#${idx + 1}`,
        formatRcLabel(r.skorRc),
        r.kegiatan,
        r.kabupatenKota,
        r.lokasi,
        `${formatAngkaId(r.volume)} ${r.satuan || ''}`.trim(),
        formatAlokasiRp1000(r.alokasiRp1000),
        String(r.tahunPengusulan),
        r.statusUsulan,
        r.isMpCk ? `P${r.prioritasUrutan ?? ''} · MP-CK #${r.mpCkUrutan ?? ''}` : `Prioritas ${r.prioritasUrutan ?? ''}`,
      ];
    });

    if (selected.length > 0) {
      body.push([
        {
          content: 'TOTAL ALOKASI 10 PRIORITAS BPBPK NTB (Rp.1000)',
          colSpan: 6,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'right' },
        },
        {
          content: formatAlokasiRp1000(totalAlokasi),
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'right' },
        },
        {
          content: formatRupiahFullFromRp1000(totalAlokasi),
          colSpan: 3,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
      ]);
    }

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [
        [
          'Rank',
          'Skor RC',
          'Kegiatan / KRO / RO / Usulan Program',
          'Kabupaten/Kota',
          'Lokasi',
          'Volume',
          'Alokasi (Rp.1000)',
          'Tahun',
          'Status',
          'Keterangan',
        ],
      ],
      body,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [11, 45, 92], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12, fontStyle: 'bold' },
        1: { halign: 'right', cellWidth: 16, fontStyle: 'bold' },
        3: { cellWidth: 28 },
        5: { halign: 'right', cellWidth: 22 },
        6: { halign: 'right', cellWidth: 26 },
        7: { halign: 'center', cellWidth: 13 },
        8: { halign: 'center', cellWidth: 22 },
        9: { cellWidth: 26 },
      },
    });
  } else {
    // mp-ck
    const selected = getMpCkList(ctx.items);
    const totalAlokasi = selected.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);
    const withRc = selected.filter((r) => r.skorRc !== null && r.skorRc !== undefined);
    const avgRc =
      withRc.length > 0
        ? withRc.reduce((acc, r) => acc + (r.skorRc ?? 0), 0) / withRc.length
        : null;

    const startY = drawDocumentHeader(
      doc,
      meta,
      printedAt,
      'Sumber Seleksi: Daftar 10 Usulan Prioritas BPBPK NTB',
      `Terpilih: ${selected.length} / 6 · Rata-rata Skor RC: ${avgRc !== null ? formatSkorRc(avgRc) : '—'} · Total Alokasi: ${formatRupiahFullFromRp1000(totalAlokasi)}`,
      ctx.userEmail
    );

    const body: RowInput[] = Array.from({ length: 6 }, (_, idx) => {
      const r = selected[idx];
      if (!r) {
        return [
          `#${idx + 1}`,
          '—',
          {
            content: `Slot MP-CK #${idx + 1} belum dipilih`,
            colSpan: 8,
            styles: { textColor: [148, 163, 184], fontStyle: 'italic' },
          },
        ];
      }
      return [
        `#${idx + 1}`,
        formatRcLabel(r.skorRc),
        r.kegiatan,
        r.kabupatenKota,
        r.lokasi,
        `${formatAngkaId(r.volume)} ${r.satuan || ''}`.trim(),
        formatAlokasiRp1000(r.alokasiRp1000),
        String(r.tahunPengusulan),
        r.statusUsulan,
        `P${r.prioritasUrutan ?? ''} · BPBPK #${r.prioritasBpbpkUrutan ?? ''}`,
      ];
    });

    if (selected.length > 0) {
      body.push([
        {
          content: 'TOTAL ALOKASI MP-CK 6 USULAN (Rp.1000)',
          colSpan: 6,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'right' },
        },
        {
          content: formatAlokasiRp1000(totalAlokasi),
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'right' },
        },
        {
          content: formatRupiahFullFromRp1000(totalAlokasi),
          colSpan: 3,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold' },
        },
      ]);
    }

    autoTable(doc, {
      startY,
      margin: { left: marginX, right: marginX, bottom: 14 },
      head: [
        [
          'Urut',
          'Skor RC',
          'Kegiatan / KRO / RO / Usulan Program',
          'Kabupaten/Kota',
          'Lokasi',
          'Volume',
          'Alokasi (Rp.1000)',
          'Tahun',
          'Status',
          'Asal Prioritas',
        ],
      ],
      body,
      theme: 'grid',
      styles: { fontSize: 7.5, cellPadding: 2, textColor: [15, 23, 42] },
      headStyles: { fillColor: [67, 56, 202], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { halign: 'center', cellWidth: 12, fontStyle: 'bold' },
        1: { halign: 'right', cellWidth: 16, fontStyle: 'bold' },
        3: { cellWidth: 28 },
        5: { halign: 'right', cellWidth: 22 },
        6: { halign: 'right', cellWidth: 26 },
        7: { halign: 'center', cellWidth: 13 },
        8: { halign: 'center', cellWidth: 22 },
        9: { cellWidth: 28 },
      },
    });
  }

  addPageFooters(doc, meta);
  doc.save(meta.filename);
  return meta.filename;
}
