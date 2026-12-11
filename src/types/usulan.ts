export type KategoriKode = 'A' | 'B' | 'C';

export type StatusUsulan = 'Usulan Baru' | 'Stok Program';

export type TahunPengusulan = 2028 | 2029;

export type KoordinatSumber =
  | 'belum_dipetakan'
  | 'peta_klik'
  | 'places_api'
  | 'manual_gps';

export interface UsulanProgram {
  id: string;
  ownerId: string;
  kategoriKode: KategoriKode;
  kategoriNama: string;
  noUrut: string;
  kegiatan: string;
  kabupatenKota: string;
  lokasi: string;
  volume: number | null;
  satuan: string;
  alokasiRp1000: number | null;
  tahunPengusulan: TahunPengusulan;
  statusUsulan: StatusUsulan;
  latitude: number | null;
  longitude: number | null;
  koordinatSumber: KoordinatSumber;
  catatanLokasi: string;
  isPrioritas?: boolean;
  prioritasUrutan?: 1 | 2 | 3 | null;
  skorRc?: number | null;
  isPrioritasBpbpk?: boolean;
  prioritasBpbpkUrutan?: number | null;
  isMpCk?: boolean;
  mpCkUrutan?: number | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UsulanFormValues {
  kategoriKode: KategoriKode;
  noUrut: string;
  kegiatan: string;
  kabupatenKota: string;
  lokasi: string;
  volume: string;
  satuan: string;
  alokasiRp1000: string;
  tahunPengusulan: TahunPengusulan;
  statusUsulan: StatusUsulan;
  skorRc: string;
  latitude: string;
  longitude: string;
  koordinatSumber: KoordinatSumber;
  catatanLokasi: string;
}

export const KATEGORI_LIST: {
  kode: KategoriKode;
  nama: string;
  singkat: string;
  pinColor: string;
  pinBorder: string;
  accentText: string;
}[] = [
  {
    kode: 'A',
    nama: 'Penyelenggaraan Sanitasi yang Layak',
    singkat: 'Sanitasi yang Layak',
    pinColor: '#0D9488',
    pinBorder: '#115E59',
    accentText: 'text-teal-700',
  },
  {
    kode: 'B',
    nama: 'Penyelenggaraan Air Minum yang Layak',
    singkat: 'Air Minum yang Layak',
    pinColor: '#2563EB',
    pinBorder: '#1E40AF',
    accentText: 'text-blue-700',
  },
  {
    kode: 'C',
    nama: 'Penataan Kawasan Strategis',
    singkat: 'Penataan Kawasan Strategis',
    pinColor: '#D97706',
    pinBorder: '#92400E',
    accentText: 'text-amber-700',
  },
];

export const KABUPATEN_KOTA_NTB = [
  'Kota Mataram',
  'Kab. Lombok Barat',
  'Kab. Lombok Tengah',
  'Kab. Lombok Timur',
  'Kab. Lombok Utara',
  'Kab. Sumbawa Barat',
  'Kab. Sumbawa',
  'Kab. Dompu',
  'Kab. Bima',
  'Kota Bima',
] as const;

export const SATUAN_OPTIONS = [
  'KK',
  'Unit',
  'L/detik',
  'SR',
  'Kegiatan',
  'M2',
  'Ha',
  'Kawasan',
] as const;

// Blueprint-synchronized field bounds
export const FIELD_LIMITS = {
  noUrutMax: 12,
  kegiatanMin: 3,
  kegiatanMax: 350,
  kabupatenKotaMin: 3,
  kabupatenKotaMax: 80,
  lokasiMin: 2,
  lokasiMax: 250,
  satuanMax: 40,
  catatanLokasiMax: 300,
  latMin: -10.5,
  latMax: -7.0,
  lngMin: 115.0,
  lngMax: 120.5,
  skorRcMin: 0,
  skorRcMax: 100,
} as const;

export function getKategoriNama(kode: KategoriKode): string {
  return KATEGORI_LIST.find((k) => k.kode === kode)?.nama ?? 'Penyelenggaraan Sanitasi yang Layak';
}

export function formatAngkaId(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 2,
  }).format(val);
}

export function formatAlokasiRp1000(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(val);
}

export function formatRupiahFullFromRp1000(totalRp1000: number): string {
  const fullRupiah = totalRp1000 * 1000;
  if (fullRupiah >= 1_000_000_000_000) {
    return `Rp ${(fullRupiah / 1_000_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} T`;
  }
  if (fullRupiah >= 1_000_000_000) {
    return `Rp ${(fullRupiah / 1_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} M`;
  }
  return `Rp ${fullRupiah.toLocaleString('id-ID')}`;
}

export function formatSkorRc(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: Number.isInteger(val) ? 0 : 1,
    maximumFractionDigits: 2,
  }).format(val);
}
