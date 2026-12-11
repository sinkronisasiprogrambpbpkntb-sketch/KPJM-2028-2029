import {
  AdvancedMarker,
  AdvancedMarkerProps,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Award,
  BookmarkCheck,
  Compass,
  Crosshair,
  FileText,
  Layers,
  MapPin,
  Printer,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FIELD_LIMITS,
  formatAlokasiRp1000,
  formatAngkaId,
  formatSkorRc,
  KATEGORI_LIST,
  KategoriKode,
  UsulanProgram,
} from '../types/usulan';

type AdvancedMarkerInstance = google.maps.marker.AdvancedMarkerElement;

interface AdvancedMarkerWithRefProps extends AdvancedMarkerProps {
  onMarkerClick: (marker: AdvancedMarkerInstance) => void;
}

function AdvancedMarkerWithRef({
  children,
  onMarkerClick,
  ...advancedMarkerProps
}: AdvancedMarkerWithRefProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <AdvancedMarker
      ref={markerRef}
      onClick={() => {
        if (marker) {
          onMarkerClick(marker);
        }
      }}
      {...advancedMarkerProps}
    >
      {children}
    </AdvancedMarker>
  );
}

interface SebaranLokasiMapProps {
  items: UsulanProgram[];
  selectedItem: UsulanProgram | null;
  pickedCoords: { lat: number; lng: number } | null;
  isPickingOnMap: boolean;
  pinningRow: UsulanProgram | null;
  batchResolving: boolean;
  batchProgressText: string | null;
  onSelectItem: (item: UsulanProgram | null) => void;
  onMapPick: (coords: { lat: number; lng: number }) => void;
  onCancelPick: () => void;
  onEditItem: (item: UsulanProgram) => void;
  onBatchGeocodeNext: () => Promise<void>;
  onPlacesReady?: (placesLib: google.maps.PlacesLibrary | null) => void;
  onPreviewPdf?: (filteredItems: UsulanProgram[], filterLabel: string) => void;
  onPrintPdf?: (filteredItems: UsulanProgram[], filterLabel: string) => void;
}

const NTB_CENTER = { lat: -8.65, lng: 117.35 };
const Z_INDEX_SELECTED = 1000;

export function SebaranLokasiMap({
  items,
  selectedItem,
  pickedCoords,
  isPickingOnMap,
  pinningRow,
  batchResolving,
  batchProgressText,
  onSelectItem,
  onMapPick,
  onCancelPick,
  onEditItem,
  onBatchGeocodeNext,
  onPlacesReady,
  onPreviewPdf,
  onPrintPdf,
}: SebaranLokasiMapProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();

  const [sectorFilter, setSectorFilter] = useState<'ALL' | KategoriKode>('ALL');
  const [onlyPrioritas, setOnlyPrioritas] = useState(false);
  const [onlyBpbpk, setOnlyBpbpk] = useState(false);
  const [onlyMpCk, setOnlyMpCk] = useState(false);
  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid' | 'terrain'>('roadmap');
  const [selectedMarker, setSelectedMarker] = useState<AdvancedMarkerInstance | null>(null);
  const [boundsWarning, setBoundsWarning] = useState<string | null>(null);

  const onPlacesReadyRef = useRef(onPlacesReady);
  onPlacesReadyRef.current = onPlacesReady;

  useEffect(() => {
    onPlacesReadyRef.current?.(placesLib ?? null);
  }, [placesLib]);

  const mappedItems = useMemo(() => {
    return items
      .filter((item) => {
        if (item.latitude === null || item.longitude === null) return false;
        if (onlyPrioritas && !item.isPrioritas) return false;
        if (onlyBpbpk && !(item.isPrioritas && item.isPrioritasBpbpk)) return false;
        if (onlyMpCk && !(item.isPrioritas && item.isPrioritasBpbpk && item.isMpCk))
          return false;
        if (sectorFilter !== 'ALL' && item.kategoriKode !== sectorFilter) return false;
        return true;
      })
      .sort((a, b) => (b.latitude ?? 0) - (a.latitude ?? 0));
  }, [items, sectorFilter, onlyPrioritas, onlyBpbpk, onlyMpCk]);

  const totalMapped = useMemo(
    () => items.filter((i) => i.latitude !== null && i.longitude !== null).length,
    [items]
  );
  const totalUnmapped = items.length - totalMapped;

  const mapFilterLabel = useMemo(() => {
    const parts: string[] = [];
    if (onlyPrioritas) parts.push('3 Prioritas Kab/Kota');
    if (onlyBpbpk) parts.push('10 Prioritas BPBPK NTB');
    if (onlyMpCk) parts.push('MP-CK (6 Usulan)');
    if (sectorFilter !== 'ALL') {
      const kat = KATEGORI_LIST.find((k) => k.kode === sectorFilter);
      parts.push(kat ? `Sektor ${kat.kode} (${kat.singkat})` : `Sektor ${sectorFilter}`);
    }
    return parts.length > 0 ? parts.join(' · ') : 'Semua Titik Terpetakan';
  }, [onlyPrioritas, onlyBpbpk, onlyMpCk, sectorFilter]);

  // Pan map smoothly when an item is selected from the table
  useEffect(() => {
    if (map && selectedItem && selectedItem.latitude !== null && selectedItem.longitude !== null) {
      map.panTo({ lat: selectedItem.latitude, lng: selectedItem.longitude });
      const currentZoom = map.getZoom() ?? 8;
      if (currentZoom < 11) {
        map.setZoom(12);
      }
    }
  }, [map, selectedItem]);

  const handleViewportPreset = (center: { lat: number; lng: number }, zoom: number) => {
    if (!map) return;
    map.panTo(center);
    map.setZoom(zoom);
  };

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      if (!isPickingOnMap && !pinningRow) return;
      const latLng = ev.detail.latLng;
      if (!latLng) return;

      if (
        latLng.lat < FIELD_LIMITS.latMin ||
        latLng.lat > FIELD_LIMITS.latMax ||
        latLng.lng < FIELD_LIMITS.lngMin ||
        latLng.lng > FIELD_LIMITS.lngMax
      ) {
        setBoundsWarning(
          'Titik klik berada di luar wilayah Provinsi NTB. Silakan klik pada area Pulau Lombok atau Sumbawa.'
        );
        return;
      }

      setBoundsWarning(null);
      onMapPick({ lat: latLng.lat, lng: latLng.lng });
    },
    [isPickingOnMap, pinningRow, onMapPick]
  );

  const getKategoriMeta = (kode: KategoriKode) =>
    KATEGORI_LIST.find((k) => k.kode === kode) ?? KATEGORI_LIST[0];

  const isPickActive = isPickingOnMap || Boolean(pinningRow);

  return (
    <section
      id="sebaran-lokasi"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Map Header & Controls */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Peta Sebaran Titik Lokasi Usulan Program NTB
          </h2>
          <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-2">
            <span>
              <strong className="font-mono tabular-nums text-slate-900">{totalMapped}</strong> titik
              terpetakan
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-mono tabular-nums text-slate-900">{totalUnmapped}</strong> belum
              memiliki koordinat
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {totalUnmapped > 0 && (
            <button
              type="button"
              onClick={() => void onBatchGeocodeNext()}
              disabled={batchResolving || !placesLib}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B2D5C] bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              title="Petakan otomatis hingga 5 usulan berikutnya menggunakan Google Places API"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {batchResolving
                ? batchProgressText || 'Memetakan lokasi...'
                : 'Petakan 5 Lokasi Otomatis'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setOnlyPrioritas((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              onlyPrioritas
                ? 'bg-amber-400 text-slate-950 border-amber-500 hover:bg-amber-300'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            {onlyPrioritas ? '3 Prioritas Kab/Kota' : 'Filter 3 Prioritas'}
          </button>

          <button
            type="button"
            onClick={() => setOnlyBpbpk((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              onlyBpbpk
                ? 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            {onlyBpbpk ? '10 Prioritas BPBPK' : 'Filter 10 BPBPK'}
          </button>

          <button
            type="button"
            onClick={() => setOnlyMpCk((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              onlyMpCk
                ? 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <BookmarkCheck className="w-3.5 h-3.5" />
            {onlyMpCk ? '6 MP-CK Terpilih' : 'Filter 6 MP-CK'}
          </button>

          {/* Sector Filter Segmented Controls */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setSectorFilter('ALL')}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                sectorFilter === 'ALL'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Semua
            </button>
            {KATEGORI_LIST.map((kat) => (
              <button
                key={kat.kode}
                type="button"
                onClick={() => setSectorFilter(kat.kode)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  sectorFilter === kat.kode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {kat.kode}. {kat.kode === 'A' ? 'Sanitasi' : kat.kode === 'B' ? 'Air Minum' : 'Kawasan'}
              </button>
            ))}
          </div>

          {onPreviewPdf && (
            <button
              type="button"
              onClick={() => onPreviewPdf(mappedItems, mapFilterLabel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Preview dokumen PDF Sebaran Lokasi"
            >
              <FileText className="w-3.5 h-3.5" />
              Preview PDF
            </button>
          )}
          {onPrintPdf && (
            <button
              type="button"
              onClick={() => onPrintPdf(mappedItems, mapFilterLabel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] transition-colors whitespace-nowrap shrink-0"
              title="Unduh / cetak laporan PDF Sebaran Lokasi"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak PDF
            </button>
          )}
        </div>
      </div>

      {/* Picking Banner */}
      {isPickActive && (
        <div className="px-5 py-2.5 bg-teal-50 border-b border-teal-200 flex flex-wrap items-center justify-between gap-2 text-xs text-teal-950">
          <div className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-teal-700 shrink-0" />
            <span>
              {pinningRow
                ? `Klik langsung pada peta NTB untuk menetapkan titik lokasi: "${pinningRow.kegiatan}" (${pinningRow.lokasi})`
                : 'Mode Pilih Titik Aktif: klik di mana saja pada peta NTB untuk mengisi koordinat form input.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelPick}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-900 bg-white border border-teal-300 rounded hover:bg-teal-100"
          >
            <X className="w-3.5 h-3.5" />
            Selesai / Batal
          </button>
        </div>
      )}

      {boundsWarning && (
        <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
          {boundsWarning}
        </div>
      )}

      {/* Map Viewport */}
      <div className="relative w-full h-[460px] lg:h-[520px] bg-slate-100">
        {apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED ? (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
            <MapPin className="w-8 h-8 text-slate-400 mb-2" />
            <p className="text-sm font-medium text-slate-800">
              Peta Google Maps gagal dimuat
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md">
              Periksa koneksi jaringan atau status kuota kunci API Google Maps Platform Anda. Anda tetap dapat memasukkan koordinat Latitude & Longitude secara manual pada formulir.
            </p>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={NTB_CENTER}
            defaultZoom={8}
            mapTypeId={mapTypeId}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            onClick={handleMapClick}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{
              width: '100%',
              height: '100%',
              cursor: isPickActive ? 'crosshair' : 'grab',
            }}
          >
            {mappedItems.map((item, idx) => {
              const meta = getKategoriMeta(item.kategoriKode);
              const isSelected = selectedItem?.id === item.id;
              return (
                <AdvancedMarkerWithRef
                  key={item.id}
                  position={{ lat: item.latitude!, lng: item.longitude! }}
                  zIndex={isSelected ? Z_INDEX_SELECTED : idx + 1}
                  title={`${item.kegiatan} — ${item.lokasi}`}
                  onMarkerClick={(marker) => {
                    setSelectedMarker(marker);
                    onSelectItem(item);
                  }}
                >
                  <Pin
                    background={meta.pinColor}
                    borderColor={
                      isSelected
                        ? '#0F172A'
                        : item.isMpCk
                        ? '#4F46E5'
                        : item.isPrioritasBpbpk
                        ? '#10B981'
                        : item.isPrioritas
                        ? '#F59E0B'
                        : meta.pinBorder
                    }
                    glyphColor="#FFFFFF"
                    glyphText={
                      item.isMpCk
                        ? `M${item.mpCkUrutan ?? ''}`
                        : item.isPrioritasBpbpk
                        ? `${item.prioritasBpbpkUrutan ?? item.kategoriKode}`
                        : item.isPrioritas
                        ? `${item.kategoriKode}${item.prioritasUrutan ?? ''}`
                        : item.kategoriKode
                    }
                    scale={
                      isSelected
                        ? 1.25
                        : item.isMpCk || item.isPrioritasBpbpk || item.isPrioritas
                        ? 1.12
                        : 1
                    }
                  />
                </AdvancedMarkerWithRef>
              );
            })}

            {/* Preview pin for picked coordinates in form */}
            {pickedCoords && !pinningRow && (
              <AdvancedMarker position={pickedCoords} zIndex={1100} title="Titik Terpilih di Form">
                <Pin
                  background="#0F172A"
                  borderColor="#FFFFFF"
                  glyphColor="#FFFFFF"
                  glyphText="+"
                  scale={1.15}
                />
              </AdvancedMarker>
            )}

            {selectedItem &&
              selectedItem.latitude !== null &&
              selectedItem.longitude !== null &&
              selectedMarker && (
                <InfoWindow
                  anchor={selectedMarker}
                  maxWidth={320}
                  onCloseClick={() => {
                    onSelectItem(null);
                    setSelectedMarker(null);
                  }}
                >
                  <div className="p-1 text-slate-900 space-y-2 max-w-[290px]">
                    <div className="text-[11px] font-semibold text-slate-500">
                      {selectedItem.kategoriKode}. {selectedItem.kategoriNama}
                    </div>
                    {selectedItem.isPrioritas && (
                      <div className="text-[11px] font-semibold text-amber-800">
                        Prioritas {selectedItem.prioritasUrutan ?? ''} · {selectedItem.kabupatenKota}
                      </div>
                    )}
                    {selectedItem.isPrioritasBpbpk && (
                      <div className="text-[11px] font-semibold text-emerald-800">
                        Prioritas BPBPK NTB #{selectedItem.prioritasBpbpkUrutan ?? ''}
                        {selectedItem.skorRc !== null && selectedItem.skorRc !== undefined
                          ? ` · Skor RC: ${formatSkorRc(selectedItem.skorRc)}`
                          : ''}
                      </div>
                    )}
                    {selectedItem.isMpCk && (
                      <div className="text-[11px] font-semibold text-indigo-700">
                        MP-CK (6 Usulan) #{selectedItem.mpCkUrutan ?? ''}
                      </div>
                    )}
                    <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                      {selectedItem.kegiatan}
                    </h4>
                    <div className="text-xs text-slate-700 space-y-1">
                      <div>
                        <span className="text-slate-500">Lokasi:</span> {selectedItem.lokasi} (
                        {selectedItem.kabupatenKota})
                      </div>
                      <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
                        <span>
                          Vol: {formatAngkaId(selectedItem.volume)} {selectedItem.satuan}
                        </span>
                        <span>·</span>
                        <span>TA {selectedItem.tahunPengusulan}</span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px]">
                        Alokasi (Rp.1000): {formatAlokasiRp1000(selectedItem.alokasiRp1000)}
                      </div>
                      <div className="text-[11px]">
                        Status: <strong>{selectedItem.statusUsulan}</strong>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-500">
                        {selectedItem.latitude.toFixed(5)}, {selectedItem.longitude.toFixed(5)}
                      </div>
                    </div>
                    <div className="pt-1 border-t border-slate-200 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onEditItem(selectedItem)}
                        className="text-xs font-medium text-[#0B2D5C] hover:underline"
                      >
                        Edit Data Usulan
                      </button>
                    </div>
                  </div>
                </InfoWindow>
              )}
          </GoogleMap>
        )}

        {/* Quick Navigation Controls overlay (top-left) */}
        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-md p-1 shadow-sm">
          <button
            type="button"
            onClick={() => handleViewportPreset({ lat: -8.65, lng: 117.35 }, 8)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-[#0B2D5C]" />
            Seluruh NTB
          </button>
          <button
            type="button"
            onClick={() => handleViewportPreset({ lat: -8.62, lng: 116.28 }, 10)}
            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
          >
            Lombok
          </button>
          <button
            type="button"
            onClick={() => handleViewportPreset({ lat: -8.55, lng: 118.05 }, 9)}
            className="px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
          >
            Sumbawa – Bima
          </button>
          <span className="h-4 w-px bg-slate-200" aria-hidden="true" />
          <button
            type="button"
            onClick={() =>
              setMapTypeId((prev) =>
                prev === 'roadmap' ? 'hybrid' : prev === 'hybrid' ? 'terrain' : 'roadmap'
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded transition-colors whitespace-nowrap"
            title="Ubah tampilan peta dasar"
          >
            <Layers className="w-3.5 h-3.5" />
            {mapTypeId === 'roadmap' ? 'Peta Jalan' : mapTypeId === 'hybrid' ? 'Satelit' : 'Medan'}
          </button>
        </div>
      </div>

      {/* Legend Bar (Zero-Pill clean typographic items) */}
      <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-5">
          {KATEGORI_LIST.map((kat) => (
            <div key={kat.kode} className="flex items-center gap-2">
              <span
                className="inline-block w-3 h-3 rounded-sm shrink-0"
                style={{ backgroundColor: kat.pinColor }}
                aria-hidden="true"
              />
              <span>
                <strong className="text-slate-900">{kat.kode}.</strong> {kat.singkat}
              </span>
            </div>
          ))}
        </div>
        <span className="text-[11px] text-slate-500">
          Klik penanda pada peta untuk melihat detail program &amp; alokasi anggaran
        </span>
      </div>
    </section>
  );
}
