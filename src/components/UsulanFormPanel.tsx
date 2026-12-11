import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Crosshair, FileText, MapPin, Printer, RotateCcw, Save, Search } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import {
  FIELD_LIMITS,
  formatRupiahFullFromRp1000,
  KABUPATEN_KOTA_NTB,
  KATEGORI_LIST,
  KategoriKode,
  SATUAN_OPTIONS,
  StatusUsulan,
  TahunPengusulan,
  UsulanFormValues,
  UsulanProgram,
} from '../types/usulan';

interface UsulanFormPanelProps {
  editingItem: UsulanProgram | null;
  pickedCoords: { lat: number; lng: number } | null;
  isPickingOnMap: boolean;
  onTogglePickOnMap: () => void;
  onClearEditing: () => void;
  onSubmit: (values: UsulanFormValues, editingId: string | null) => Promise<void>;
  onPlacesQuotaError: () => void;
  onPreviewPdf?: (formDraft: UsulanFormValues, isEditing: boolean) => void;
  onPrintPdf?: (formDraft: UsulanFormValues, isEditing: boolean) => void;
}

const DEFAULT_FORM: UsulanFormValues = {
  kategoriKode: 'A',
  noUrut: '1.',
  kegiatan: '',
  kabupatenKota: 'Kota Mataram',
  lokasi: '',
  volume: '',
  satuan: 'KK',
  alokasiRp1000: '',
  tahunPengusulan: 2028,
  statusUsulan: 'Usulan Baru',
  skorRc: '',
  latitude: '',
  longitude: '',
  koordinatSumber: 'belum_dipetakan',
  catatanLokasi: '',
};

interface PlaceSuggestionItem {
  placeId: string;
  mainText: string;
  secondaryText: string;
  fetchPlace: () => google.maps.places.Place;
}

export function UsulanFormPanel({
  editingItem,
  pickedCoords,
  isPickingOnMap,
  onTogglePickOnMap,
  onClearEditing,
  onSubmit,
  onPlacesQuotaError,
  onPreviewPdf,
  onPrintPdf,
}: UsulanFormPanelProps) {
  const [form, setForm] = useState<UsulanFormValues>(DEFAULT_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Google Places Autocomplete (New) state
  const placesLib = useMapsLibrary('places');
  const [placeQuery, setPlaceQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [placeLookupError, setPlaceLookupError] = useState<string | null>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastPlaceKeyRef = useRef<string>('');
  const onQuotaErrorRef = useRef(onPlacesQuotaError);
  onQuotaErrorRef.current = onPlacesQuotaError;

  // Populate form when editing an item
  useEffect(() => {
    if (editingItem) {
      setForm({
        kategoriKode: editingItem.kategoriKode,
        noUrut: editingItem.noUrut,
        kegiatan: editingItem.kegiatan,
        kabupatenKota: editingItem.kabupatenKota,
        lokasi: editingItem.lokasi,
        volume: editingItem.volume !== null ? String(editingItem.volume) : '',
        satuan: editingItem.satuan,
        alokasiRp1000:
          editingItem.alokasiRp1000 !== null ? String(editingItem.alokasiRp1000) : '',
        tahunPengusulan: editingItem.tahunPengusulan,
        statusUsulan: editingItem.statusUsulan,
        skorRc:
          editingItem.skorRc !== null && editingItem.skorRc !== undefined
            ? String(editingItem.skorRc)
            : '',
        latitude: editingItem.latitude !== null ? String(editingItem.latitude) : '',
        longitude: editingItem.longitude !== null ? String(editingItem.longitude) : '',
        koordinatSumber: editingItem.koordinatSumber,
        catatanLokasi: editingItem.catatanLokasi,
      });
      setFormError(null);
      setFormSuccess(null);
    } else {
      setForm(DEFAULT_FORM);
    }
  }, [editingItem]);

  // Apply coordinates when user clicks on the map
  useEffect(() => {
    if (pickedCoords) {
      setForm((prev) => ({
        ...prev,
        latitude: pickedCoords.lat.toFixed(6),
        longitude: pickedCoords.lng.toFixed(6),
        koordinatSumber: 'peta_klik',
      }));
    }
  }, [pickedCoords]);

  // Debounced Places API (New) AutocompleteSuggestion lookup
  useEffect(() => {
    const trimmed = placeQuery.trim();
    if (!placesLib || trimmed.length < 3) {
      setSuggestions([]);
      return;
    }
    if (lastPlaceKeyRef.current === trimmed) {
      return;
    }

    const timer = window.setTimeout(async () => {
      lastPlaceKeyRef.current = trimmed;
      setSearchingPlace(true);
      setPlaceLookupError(null);

      try {
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const request: google.maps.places.AutocompleteRequest = {
          input: `${trimmed}, Nusa Tenggara Barat`,
          sessionToken: sessionTokenRef.current,
          includedRegionCodes: ['id'],
          locationBias: {
            west: 115.7,
            south: -9.15,
            east: 119.35,
            north: -8.05,
          },
        };
        const response = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions(
          request
        );
        const mapped: PlaceSuggestionItem[] = [];
        for (const s of response.suggestions) {
          const pred = s.placePrediction;
          if (pred) {
            mapped.push({
              placeId: pred.placeId,
              mainText: pred.mainText?.text || pred.text?.text || trimmed,
              secondaryText: pred.secondaryText?.text || 'Nusa Tenggara Barat',
              fetchPlace: () => pred.toPlace(),
            });
          }
        }
        setSuggestions(mapped.slice(0, 5));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          onQuotaErrorRef.current();
          setPlaceLookupError('Kuota Google Places tercapai. Gunakan klik langsung pada peta.');
        } else {
          setPlaceLookupError('Pencarian lokasi gagal. Anda dapat klik langsung di peta.');
        }
        setSuggestions([]);
      } finally {
        setSearchingPlace(false);
      }
    }, 380);

    return () => window.clearTimeout(timer);
  }, [placeQuery, placesLib]);

  const handleSelectSuggestion = async (item: PlaceSuggestionItem) => {
    try {
      const place = item.fetchPlace();
      await place.fetchFields({ fields: ['location', 'displayName', 'formattedAddress'] });
      sessionTokenRef.current = null;
      setSuggestions([]);

      const loc = place.location;
      if (loc) {
        const lat = loc.lat();
        const lng = loc.lng();
        if (
          lat >= FIELD_LIMITS.latMin &&
          lat <= FIELD_LIMITS.latMax &&
          lng >= FIELD_LIMITS.lngMin &&
          lng <= FIELD_LIMITS.lngMax
        ) {
          setForm((prev) => ({
            ...prev,
            latitude: lat.toFixed(6),
            longitude: lng.toFixed(6),
            koordinatSumber: 'places_api',
            lokasi: prev.lokasi.trim() ? prev.lokasi : item.mainText,
          }));
          setPlaceQuery('');
          setPlaceLookupError(null);
        } else {
          setPlaceLookupError(
            'Titik yang dipilih berada di luar batas geografis Provinsi NTB.'
          );
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        onPlacesQuotaError();
      }
      setPlaceLookupError('Gagal mengambil koordinat tempat tersebut.');
    }
  };

  const handleReset = () => {
    setForm(DEFAULT_FORM);
    setPlaceQuery('');
    setSuggestions([]);
    setFormError(null);
    setFormSuccess(null);
    onClearEditing();
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (form.kegiatan.trim().length < FIELD_LIMITS.kegiatanMin) {
      setFormError('Nama Kegiatan/KRO/RO/Usulan Program minimal 3 karakter.');
      return;
    }
    if (form.lokasi.trim().length < FIELD_LIMITS.lokasiMin) {
      setFormError('Lokasi desa/kelurahan/kecamatan wajib diisi.');
      return;
    }

    if (form.latitude.trim() || form.longitude.trim()) {
      const latNum = Number(form.latitude.replace(',', '.'));
      const lngNum = Number(form.longitude.replace(',', '.'));
      if (
        !Number.isFinite(latNum) ||
        !Number.isFinite(lngNum) ||
        latNum < FIELD_LIMITS.latMin ||
        latNum > FIELD_LIMITS.latMax ||
        lngNum < FIELD_LIMITS.lngMin ||
        lngNum > FIELD_LIMITS.lngMax
      ) {
        setFormError(
          `Koordinat harus berada di wilayah NTB (Lintang ${FIELD_LIMITS.latMin} s.d. ${FIELD_LIMITS.latMax}, Bujur ${FIELD_LIMITS.lngMin} s.d. ${FIELD_LIMITS.lngMax}).`
        );
        return;
      }
    }

    if (form.skorRc.trim()) {
      const rcNum = Number(form.skorRc.replace(',', '.'));
      if (
        !Number.isFinite(rcNum) ||
        rcNum < FIELD_LIMITS.skorRcMin ||
        rcNum > FIELD_LIMITS.skorRcMax
      ) {
        setFormError(
          `Skor RC harus berupa angka antara ${FIELD_LIMITS.skorRcMin} hingga ${FIELD_LIMITS.skorRcMax}.`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      await onSubmit(form, editingItem ? editingItem.id : null);
      setFormSuccess(
        editingItem
          ? 'Perubahan data usulan berhasil disimpan.'
          : 'Data usulan baru berhasil ditambahkan dan dipetakan.'
      );
      if (!editingItem) {
        setForm((prev) => ({
          ...DEFAULT_FORM,
          kategoriKode: prev.kategoriKode,
          kabupatenKota: prev.kabupatenKota,
          tahunPengusulan: prev.tahunPengusulan,
        }));
      } else {
        onClearEditing();
      }
      setPlaceQuery('');
      setSuggestions([]);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan data usulan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const alokasiPreviewNumber = Number(form.alokasiRp1000.replace(/[^\d]/g, ''));

  return (
    <section
      id="input-usulan"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {editingItem ? 'Edit Data Usulan Program' : 'Input Data Usulan Program'}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Isian terstruktur sesuai Tabel 1 KPJM NTB TA. 2028–2029 beserta titik koordinat lokasi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onPreviewPdf && (
            <button
              type="button"
              onClick={() => onPreviewPdf(form, Boolean(editingItem))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Preview lembar isian PDF"
            >
              <FileText className="w-3.5 h-3.5" />
              Preview PDF
            </button>
          )}
          {onPrintPdf && (
            <button
              type="button"
              onClick={() => onPrintPdf(form, Boolean(editingItem))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] transition-colors whitespace-nowrap shrink-0"
              title="Unduh / cetak lembar isian PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          )}
          {editingItem && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Batal Edit
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Sektor / Kategori */}
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Kategori Program (Sektor)
            </label>
            <select
              value={form.kategoriKode}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  kategoriKode: e.target.value as KategoriKode,
                }))
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            >
              {KATEGORI_LIST.map((kat) => (
                <option key={kat.kode} value={kat.kode}>
                  {kat.kode}. {kat.nama}
                </option>
              ))}
            </select>
          </div>

          {/* No Urut */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              No. Urut
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.noUrutMax}
              value={form.noUrut}
              onChange={(e) => setForm((prev) => ({ ...prev, noUrut: e.target.value }))}
              placeholder="1."
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              required
            />
          </div>

          {/* Tahun Pengusulan */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tahun Pengusulan
            </label>
            <select
              value={form.tahunPengusulan}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  tahunPengusulan: Number(e.target.value) as TahunPengusulan,
                }))
              }
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            >
              <option value={2028}>2028</option>
              <option value={2029}>2029</option>
            </select>
          </div>

          {/* Status Usulan */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Status Usulan
            </label>
            <select
              value={form.statusUsulan}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  statusUsulan: e.target.value as StatusUsulan,
                }))
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            >
              <option value="Usulan Baru">Usulan Baru</option>
              <option value="Stok Program">Stok Program</option>
            </select>
          </div>

          {/* Kegiatan/KRO/RO/Usulan Program */}
          <div className="md:col-span-12">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Kegiatan / KRO / RO / Usulan Program
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.kegiatanMax}
              value={form.kegiatan}
              onChange={(e) => setForm((prev) => ({ ...prev, kegiatan: e.target.value }))}
              placeholder="Contoh: Pembangunan IPLT Banjar / Perluasan SPAM Bintang Bano"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              required
            />
          </div>

          {/* Kabupaten / Kota */}
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Kabupaten / Kota (NTB)
            </label>
            <select
              value={form.kabupatenKota}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, kabupatenKota: e.target.value }))
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            >
              {KABUPATEN_KOTA_NTB.map((kab) => (
                <option key={kab} value={kab}>
                  {kab}
                </option>
              ))}
            </select>
          </div>

          {/* Lokasi */}
          <div className="md:col-span-8">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Lokasi (Desa / Kelurahan / Kecamatan / Kawasan)
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.lokasiMax}
              value={form.lokasi}
              onChange={(e) => setForm((prev) => ({ ...prev, lokasi: e.target.value }))}
              placeholder="Contoh: Desa Lekong, Kecamatan Alas Barat"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              required
            />
          </div>

          {/* Volume */}
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Vol.
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={form.volume}
              onChange={(e) => setForm((prev) => ({ ...prev, volume: e.target.value }))}
              placeholder="Contoh: 51354 atau 23,25"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            />
          </div>

          {/* Satuan */}
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Satuan
            </label>
            <input
              list="satuan-kpjm-options"
              type="text"
              maxLength={FIELD_LIMITS.satuanMax}
              value={form.satuan}
              onChange={(e) => setForm((prev) => ({ ...prev, satuan: e.target.value }))}
              placeholder="KK / Unit / L/detik / Ha"
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            />
            <datalist id="satuan-kpjm-options">
              {SATUAN_OPTIONS.map((sat) => (
                <option key={sat} value={sat} />
              ))}
            </datalist>
          </div>

          {/* Alokasi Rp.1000 */}
          <div className="md:col-span-4">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Alokasi (Rp.1000)
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                value={form.alokasiRp1000}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    alokasiRp1000: e.target.value.replace(/[^\d]/g, ''),
                  }))
                }
                placeholder="Contoh: 21617659 (dalam ribuan rupiah)"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              />
              {alokasiPreviewNumber > 0 && (
                <span className="mt-1 block text-xs text-slate-500 font-mono tabular-nums">
                  Nilai penuh: {formatRupiahFullFromRp1000(alokasiPreviewNumber)}
                </span>
              )}
            </div>
          </div>

          {/* Skor RC */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Skor RC (0–100)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={form.skorRc}
              onChange={(e) => setForm((prev) => ({ ...prev, skorRc: e.target.value }))}
              placeholder="Contoh: 87,5"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
            />
          </div>
        </div>

        {/* Titik Koordinat & Sebaran Lokasi */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Penentuan Titik Lokasi Geospasial
              </h3>
              <p className="text-xs text-slate-600">
                Cari lokasi melalui Google Places atau klik langsung pada peta sebaran NTB
              </p>
            </div>
            <button
              type="button"
              onClick={onTogglePickOnMap}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                isPickingOnMap
                  ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                  : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              {isPickingOnMap ? 'Mode Pilih Peta Aktif (Klik Peta)' : 'Pilih Titik di Peta'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Pencarian Google Places */}
            <div className="md:col-span-6 relative">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Cari Lokasi di Google Maps (Places API)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={placeQuery}
                  onChange={(e) => {
                    lastPlaceKeyRef.current = '';
                    setPlaceQuery(e.target.value);
                  }}
                  placeholder="Ketik kecamatan, desa, atau nama lokasi di NTB..."
                  className="w-full h-10 pl-9 pr-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
                />
              </div>

              {searchingPlace && (
                <p className="text-xs text-slate-500 mt-1">Mencari titik lokasi...</p>
              )}
              {placeLookupError && (
                <p className="text-xs text-amber-700 mt-1">{placeLookupError}</p>
              )}

              {suggestions.length > 0 && (
                <ul className="mt-1 border border-slate-200 rounded-md bg-white divide-y divide-slate-100 shadow-sm z-20 relative">
                  {suggestions.map((item) => (
                    <li key={item.placeId}>
                      <button
                        type="button"
                        onClick={() => void handleSelectSuggestion(item)}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 transition-colors flex items-start gap-2"
                      >
                        <MapPin className="w-4 h-4 text-[#0B2D5C] mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-medium text-slate-900">
                            {item.mainText}
                          </div>
                          <div className="text-xs text-slate-500">{item.secondaryText}</div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Latitude */}
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Latitude (Lintang)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.latitude}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    latitude: e.target.value,
                    koordinatSumber: e.target.value.trim() ? 'manual_gps' : 'belum_dipetakan',
                  }))
                }
                placeholder="-8.583069"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              />
            </div>

            {/* Longitude */}
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Longitude (Bujur)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={form.longitude}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    longitude: e.target.value,
                    koordinatSumber: e.target.value.trim() ? 'manual_gps' : 'belum_dipetakan',
                  }))
                }
                placeholder="116.116547"
                className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              />
            </div>

            {/* Catatan Lokasi */}
            <div className="md:col-span-12">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Catatan Titik Lokasi (Opsional)
              </label>
              <input
                type="text"
                maxLength={FIELD_LIMITS.catatanLokasiMax}
                value={form.catatanLokasi}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, catatanLokasi: e.target.value }))
                }
                placeholder="Keterangan patok/koordinat lapangan atau cakupan layanan"
                className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B2D5C]/20 focus:border-[#0B2D5C]"
              />
            </div>
          </div>
        </div>

        {formError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
            {formError}
          </div>
        )}
        {formSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-800">
            {formSuccess}
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Reset Form
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {submitting
              ? 'Menyimpan...'
              : editingItem
              ? 'Simpan Perubahan'
              : 'Simpan Usulan Program'}
          </button>
        </div>
      </form>
    </section>
  );
}
