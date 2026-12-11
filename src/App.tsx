import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Award,
  BookmarkCheck,
  FilePlus2,
  FileText,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Printer,
  Star,
  Table2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PdfPreviewModal } from './components/PdfPreviewModal';
import { SebaranLokasiMap } from './components/SebaranLokasiMap';
import { UsulanFormPanel } from './components/UsulanFormPanel';
import { UsulanMpCkPanel } from './components/UsulanMpCkPanel';
import { UsulanPrioritasBpbpkPanel } from './components/UsulanPrioritasBpbpkPanel';
import { UsulanPrioritasPanel } from './components/UsulanPrioritasPanel';
import { UsulanTable } from './components/UsulanTable';
import { auth, googleProvider } from './lib/firebase';
import {
  generateAndDownloadMenuPdf,
  PdfMenuKey,
  PdfReportContext,
} from './lib/pdfExport';
import {
  createUsulan,
  deleteUsulan,
  ensureSeedSupplementTpstRaberas,
  ensureUserPrivateProfile,
  importPdfSeedBatch,
  MpCkUpdateItem,
  PrioritasBpbpkUpdateItem,
  PrioritasUpdateItem,
  subscribeUsulanByOwner,
  updateUsulan,
  updateUsulanCoordinates,
  updateUsulanMpCkBatch,
  updateUsulanPrioritasBatch,
  updateUsulanPrioritasBpbpkBatch,
  updateUsulanSkorRc,
} from './lib/usulanService';
import {
  FIELD_LIMITS,
  formatRupiahFullFromRp1000,
  KATEGORI_LIST,
  UsulanFormValues,
  UsulanProgram,
} from './types/usulan';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';

function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [items, setItems] = useState<UsulanProgram[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [seededPdf2028, setSeededPdf2028] = useState(false);
  const [importingSeed, setImportingSeed] = useState(false);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  // Form & Map coordination states
  const [editingItem, setEditingItem] = useState<UsulanProgram | null>(null);
  const [selectedItem, setSelectedItem] = useState<UsulanProgram | null>(null);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isPickingOnMap, setIsPickingOnMap] = useState(false);
  const [pinningRow, setPinningRow] = useState<UsulanProgram | null>(null);

  // Google Places batch/row resolution state
  const placesLibRef = useRef<google.maps.PlacesLibrary | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [batchResolving, setBatchResolving] = useState(false);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  // Checklist & 3 Usulan Prioritas + 10 Prioritas BPBPK NTB + MP-CK 6 Usulan state
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [savingPrioritas, setSavingPrioritas] = useState(false);
  const [savingBpbpk, setSavingBpbpk] = useState(false);
  const [savingMpCk, setSavingMpCk] = useState(false);
  const [tableKabFilter, setTableKabFilter] = useState<string>('ALL');

  // Left sidebar navigation state
  const [activeSection, setActiveSection] = useState<string>('sebaran-lokasi');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Case A Google Maps Quota banner state
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setItems([]);
      setSeededPdf2028(false);
      return;
    }

    let cancelled = false;
    setLoadingItems(true);
    setFirestoreError(null);

    void ensureUserPrivateProfile(uid, user?.displayName ?? null, user?.email ?? null)
      .then((profile) => {
        if (!cancelled) {
          setSeededPdf2028(profile.seededPdf2028);
        }
      })
      .catch((err) => {
        if (!cancelled && err instanceof Error) {
          setFirestoreError(err);
        }
      });

    const unsub = subscribeUsulanByOwner(
      uid,
      (data) => {
        if (!cancelled) {
          setItems(data);
          setLoadingItems(false);
        }
      },
      (err) => {
        if (!cancelled) {
          setFirestoreError(err);
          setLoadingItems(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, uid, user?.displayName, user?.email]);

  useEffect(() => {
    if (!uid || !seededPdf2028 || loadingItems || items.length === 0) return;
    const syncKey = `kpjm_ntb_sync_tpst_raberas_v1_${uid}`;
    const alreadyExists = items.some(
      (item) => item.kegiatan.trim().toLowerCase() === 'pembangunan tpst raberas'
    );
    if (alreadyExists) {
      localStorage.setItem(syncKey, 'done');
      return;
    }
    if (localStorage.getItem(syncKey) === 'done') return;

    localStorage.setItem(syncKey, 'done');
    void ensureSeedSupplementTpstRaberas(uid).then((created) => {
      if (created) {
        setActionFeedback(
          'Usulan "Pembangunan TPST Raberas" (Kab. Sumbawa · Rp 33.000.000 ribu) berhasil ditambahkan ke daftar.'
        );
      }
    });
  }, [uid, seededPdf2028, loadingItems, items]);

  if (firestoreError) {
    throw firestoreError;
  }

  const handleGoogleLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setEditingItem(null);
    setSelectedItem(null);
    setPickedCoords(null);
    setIsPickingOnMap(false);
    setPinningRow(null);
  };

  const handleImportSeed = async () => {
    if (!uid) return;
    setImportingSeed(true);
    setActionFeedback(null);
    try {
      const count = await importPdfSeedBatch(uid);
      localStorage.setItem(`kpjm_ntb_sync_tpst_raberas_v1_${uid}`, 'done');
      setSeededPdf2028(true);
      setActionFeedback(`${count} data usulan Tabel 1 KPJM NTB TA. 2028–2029 berhasil dimuat.`);
    } finally {
      setImportingSeed(false);
    }
  };

  const handleSubmitForm = async (values: UsulanFormValues, editingId: string | null) => {
    if (!uid) return;
    if (editingId) {
      await updateUsulan(editingId, values, uid);
    } else {
      await createUsulan(values, uid);
    }
    setPickedCoords(null);
    setIsPickingOnMap(false);
  };

  const handleDeleteItem = async (item: UsulanProgram) => {
    await deleteUsulan(item.id);
    if (selectedItem?.id === item.id) {
      setSelectedItem(null);
    }
    if (editingItem?.id === item.id) {
      setEditingItem(null);
    }
  };

  const handleMapPick = useCallback(
    async (coords: { lat: number; lng: number }) => {
      if (pinningRow) {
        const target = pinningRow;
        setPinningRow(null);
        await updateUsulanCoordinates(target.id, coords.lat, coords.lng, 'peta_klik');
        setActionFeedback(
          `Titik lokasi untuk "${target.kegiatan}" berhasil ditetapkan di (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}).`
        );
        return;
      }

      if (isPickingOnMap) {
        setPickedCoords(coords);
        setIsPickingOnMap(false);
      }
    },
    [pinningRow, isPickingOnMap]
  );

  const geocodeSingleRowWithPlaces = useCallback(
    async (row: UsulanProgram): Promise<boolean> => {
      const placesLib = placesLibRef.current;
      if (!placesLib) {
        setActionFeedback('Layanan Google Places sedang dimuat. Silakan coba beberapa detik lagi.');
        return false;
      }

      const queryText = `${row.lokasi}, ${row.kabupatenKota}, Nusa Tenggara Barat, Indonesia`;
      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: queryText,
          fields: ['location', 'displayName'],
          maxResultCount: 1,
          region: 'id',
        });

        const found = places?.[0];
        if (!found?.location) {
          return false;
        }

        const lat = found.location.lat();
        const lng = found.location.lng();
        if (
          lat < FIELD_LIMITS.latMin ||
          lat > FIELD_LIMITS.latMax ||
          lng < FIELD_LIMITS.lngMin ||
          lng > FIELD_LIMITS.lngMax
        ) {
          return false;
        }

        await updateUsulanCoordinates(row.id, lat, lng, 'places_api');
        return true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          setMapsQuotaExceeded(true);
        }
        throw err;
      }
    },
    []
  );

  const handleGeocodeItem = async (row: UsulanProgram) => {
    setResolvingId(row.id);
    setActionFeedback(null);
    try {
      const ok = await geocodeSingleRowWithPlaces(row);
      if (ok) {
        setActionFeedback(`Koordinat untuk "${row.kegiatan}" berhasil dipetakan via Google Places.`);
      } else {
        setActionFeedback(
          `Lokasi "${row.lokasi}" tidak ditemukan otomatis di NTB. Gunakan tombol "Pin Peta" untuk menandai titik manual.`
        );
      }
    } catch {
      setActionFeedback(
        'Gagal mencari lokasi via Google Places. Gunakan tombol "Pin Peta" untuk menandai titik langsung di peta.'
      );
    } finally {
      setResolvingId(null);
    }
  };

  const handleBatchGeocodeNext = async () => {
    const unmapped = items
      .filter((i) => i.latitude === null || i.longitude === null)
      .slice(0, 5);
    if (unmapped.length === 0) return;

    setBatchResolving(true);
    let successCount = 0;
    try {
      for (let idx = 0; idx < unmapped.length; idx++) {
        setBatchProgressText(`Memetakan ${idx + 1}/${unmapped.length}...`);
        const ok = await geocodeSingleRowWithPlaces(unmapped[idx]);
        if (ok) successCount += 1;
      }
      setActionFeedback(
        `Pemetaan otomatis selesai: ${successCount} dari ${unmapped.length} lokasi berhasil dipetakan.`
      );
    } catch {
      setActionFeedback(
        `Pemetaan batch dihentikan setelah ${successCount} lokasi. Gunakan "Pin Peta" jika kuota tercapai.`
      );
    } finally {
      setBatchResolving(false);
      setBatchProgressText(null);
    }
  };

  const handleToggleCheck = useCallback((id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const handleToggleCheckMany = useCallback((ids: string[], checked: boolean) => {
    setCheckedIds((prev) => {
      const nextSet = new Set(prev);
      for (const id of ids) {
        if (checked) {
          nextSet.add(id);
        } else {
          nextSet.delete(id);
        }
      }
      return Array.from(nextSet);
    });
  }, []);

  const handleAddCheckedToPrioritas = async () => {
    const selectedSet = new Set(checkedIds);
    const chosenItems = items.filter((i) => selectedSet.has(i.id));
    if (chosenItems.length === 0) return;

    const newCandidates = chosenItems.filter((i) => !i.isPrioritas);
    if (newCandidates.length === 0) {
      setActionFeedback('Semua usulan yang dicentang sudah berada dalam daftar 3 Usulan Prioritas.');
      setCheckedIds([]);
      return;
    }

    // Group existing priorities and new candidates by Kabupaten/Kota
    const existingByKab: Record<string, UsulanProgram[]> = {};
    for (const item of items) {
      if (item.isPrioritas) {
        if (!existingByKab[item.kabupatenKota]) existingByKab[item.kabupatenKota] = [];
        existingByKab[item.kabupatenKota].push(item);
      }
    }

    const candidatesByKab: Record<string, UsulanProgram[]> = {};
    for (const cand of newCandidates) {
      if (!candidatesByKab[cand.kabupatenKota]) candidatesByKab[cand.kabupatenKota] = [];
      candidatesByKab[cand.kabupatenKota].push(cand);
    }

    const overloadedKab: string[] = [];
    for (const kab of Object.keys(candidatesByKab)) {
      const currentCount = (existingByKab[kab] ?? []).length;
      const incomingCount = candidatesByKab[kab].length;
      if (currentCount + incomingCount > 3) {
        overloadedKab.push(
          `${kab} (sudah terisi ${currentCount}/3, dipilih ${incomingCount} tambahan)`
        );
      }
    }

    if (overloadedKab.length > 0) {
      setActionFeedback(
        `Maksimal 3 usulan prioritas per Kab/Kota terlampaui pada: ${overloadedKab.join('; ')}. Kurangi pilihan ceklist atau keluarkan salah satu prioritas terlebih dahulu.`
      );
      return;
    }

    const updates: PrioritasUpdateItem[] = [];
    for (const kab of Object.keys(candidatesByKab)) {
      const existingList = existingByKab[kab] ?? [];
      const usedRanks = new Set(existingList.map((e) => e.prioritasUrutan).filter(Boolean));
      const availableRanks = ([1, 2, 3] as const).filter((r) => !usedRanks.has(r));

      candidatesByKab[kab].forEach((cand, idx) => {
        const rank = availableRanks[idx] ?? ((existingList.length + idx + 1) as 1 | 2 | 3);
        updates.push({
          id: cand.id,
          isPrioritas: true,
          prioritasUrutan: rank,
        });
      });
    }

    setSavingPrioritas(true);
    try {
      await updateUsulanPrioritasBatch(updates);
      setCheckedIds([]);
      setActionFeedback(
        `${updates.length} usulan berhasil ditambahkan ke daftar 3 Usulan Prioritas Kab/Kota.`
      );
      document.getElementById('prioritas-kabkota')?.scrollIntoView({ behavior: 'smooth' });
    } finally {
      setSavingPrioritas(false);
    }
  };

  const removePrioritasIds = async (idsToRemove: string[]) => {
    const removeSet = new Set(idsToRemove);
    const affectedKabs = new Set(
      items.filter((i) => removeSet.has(i.id)).map((i) => i.kabupatenKota)
    );

    const updates: PrioritasUpdateItem[] = [];
    for (const id of idsToRemove) {
      updates.push({ id, isPrioritas: false, prioritasUrutan: null });
    }

    // Re-compact remaining priorities (1, 2, ...) in affected Kabupaten/Kota
    for (const kab of affectedKabs) {
      const remaining = items
        .filter((i) => i.kabupatenKota === kab && i.isPrioritas && !removeSet.has(i.id))
        .sort((a, b) => (a.prioritasUrutan ?? 99) - (b.prioritasUrutan ?? 99));

      remaining.forEach((rem, idx) => {
        const nextRank = (idx + 1) as 1 | 2 | 3;
        if (rem.prioritasUrutan !== nextRank) {
          updates.push({ id: rem.id, isPrioritas: true, prioritasUrutan: nextRank });
        }
      });
    }

    const alsoBpbpkIds = items
      .filter((i) => removeSet.has(i.id) && i.isPrioritasBpbpk)
      .map((i) => i.id);
    const alsoMpCkIds = items
      .filter((i) => removeSet.has(i.id) && i.isMpCk)
      .map((i) => i.id);

    setSavingPrioritas(true);
    try {
      await updateUsulanPrioritasBatch(updates);
      if (alsoBpbpkIds.length > 0) {
        await removeBpbpkIds(alsoBpbpkIds);
      } else if (alsoMpCkIds.length > 0) {
        await removeMpCkIds(alsoMpCkIds);
      }
      setCheckedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      setActionFeedback(
        alsoMpCkIds.length > 0
          ? `${idsToRemove.length} usulan dikeluarkan dari Prioritas Kab/Kota (sekaligus Prioritas BPBPK NTB & MP-CK).`
          : alsoBpbpkIds.length > 0
          ? `${idsToRemove.length} usulan dikeluarkan dari Prioritas Kab/Kota (sekaligus Prioritas BPBPK NTB).`
          : `${idsToRemove.length} usulan dikeluarkan dari daftar prioritas.`
      );
    } finally {
      setSavingPrioritas(false);
    }
  };

  const handleMovePrioritas = async (
    kabupatenKota: string,
    itemId: string,
    direction: 'up' | 'down'
  ) => {
    const list = items
      .filter((i) => i.kabupatenKota === kabupatenKota && i.isPrioritas)
      .sort((a, b) => {
        const oa = a.prioritasUrutan ?? 99;
        const ob = b.prioritasUrutan ?? 99;
        if (oa !== ob) return oa - ob;
        return a.kegiatan.localeCompare(b.kegiatan, 'id');
      });

    const idx = list.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;

    const reordered = [...list];
    const temp = reordered[idx];
    reordered[idx] = reordered[swapIdx];
    reordered[swapIdx] = temp;

    const updates: PrioritasUpdateItem[] = reordered.map((item, i) => ({
      id: item.id,
      isPrioritas: true,
      prioritasUrutan: (i + 1) as 1 | 2 | 3,
    }));

    setSavingPrioritas(true);
    try {
      await updateUsulanPrioritasBatch(updates);
    } finally {
      setSavingPrioritas(false);
    }
  };

  // --- Skor RC & 10 Usulan Prioritas BPBPK NTB Handlers ---
  const handleUpdateSkorRc = async (itemId: string, skorRc: number | null) => {
    await updateUsulanSkorRc(itemId, skorRc);
  };

  const handleAutoPickTop10ByRc = async () => {
    const kabPool = items.filter((i) => i.isPrioritas);
    if (kabPool.length === 0) {
      setActionFeedback(
        'Belum ada usulan pada daftar 3 Prioritas Kab/Kota. Pilih Prioritas Kab/Kota terlebih dahulu sebelum menentukan 10 Prioritas BPBPK NTB.'
      );
      return;
    }

    const scored = kabPool
      .filter((i) => i.skorRc !== null && i.skorRc !== undefined)
      .sort((a, b) => {
        const rcDiff = (b.skorRc ?? 0) - (a.skorRc ?? 0);
        if (rcDiff !== 0) return rcDiff;
        const oa = a.prioritasUrutan ?? 99;
        const ob = b.prioritasUrutan ?? 99;
        if (oa !== ob) return oa - ob;
        return (b.alokasiRp1000 ?? 0) - (a.alokasiRp1000 ?? 0);
      });

    if (scored.length === 0) {
      setActionFeedback(
        'Belum ada usulan Prioritas Kab/Kota yang memiliki Skor RC. Isi Skor RC (0–100) pada daftar Prioritas Kab/Kota terlebih dahulu.'
      );
      return;
    }

    const top10 = scored.slice(0, 10);
    const top10Ids = new Set(top10.map((i) => i.id));
    const updates: PrioritasBpbpkUpdateItem[] = [];

    for (const item of items) {
      if (item.isPrioritasBpbpk && !top10Ids.has(item.id)) {
        updates.push({
          id: item.id,
          isPrioritasBpbpk: false,
          prioritasBpbpkUrutan: null,
        });
      }
    }

    top10.forEach((item, idx) => {
      const rank = idx + 1;
      if (!item.isPrioritasBpbpk || item.prioritasBpbpkUrutan !== rank) {
        updates.push({
          id: item.id,
          isPrioritasBpbpk: true,
          prioritasBpbpkUrutan: rank,
        });
      }
    });

    if (updates.length === 0) {
      setActionFeedback(
        'Daftar 10 Prioritas BPBPK NTB sudah sesuai dengan Skor RC tertinggi dari Prioritas Kab/Kota.'
      );
      return;
    }

    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch(updates);
      setActionFeedback(
        `${top10.length} usulan Prioritas Kab/Kota dengan Skor RC tertinggi ditetapkan sebagai Prioritas BPBPK NTB.`
      );
    } finally {
      setSavingBpbpk(false);
    }
  };

  const handleReorderBpbpkByRc = async () => {
    const selected = items
      .filter((i) => i.isPrioritas && i.isPrioritasBpbpk)
      .sort((a, b) => {
        const rcDiff = (b.skorRc ?? -1) - (a.skorRc ?? -1);
        if (rcDiff !== 0) return rcDiff;
        return (a.prioritasBpbpkUrutan ?? 99) - (b.prioritasBpbpkUrutan ?? 99);
      });

    const updates: PrioritasBpbpkUpdateItem[] = [];
    selected.forEach((item, idx) => {
      const rank = idx + 1;
      if (item.prioritasBpbpkUrutan !== rank) {
        updates.push({
          id: item.id,
          isPrioritasBpbpk: true,
          prioritasBpbpkUrutan: rank,
        });
      }
    });

    if (updates.length === 0) return;
    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch(updates);
      setActionFeedback('Peringkat Prioritas BPBPK NTB diurutkan ulang berdasarkan Skor RC tertinggi.');
    } finally {
      setSavingBpbpk(false);
    }
  };

  const handleAddCheckedToBpbpk = async () => {
    const selectedSet = new Set(checkedIds);
    const chosen = items.filter((i) => selectedSet.has(i.id));
    if (chosen.length === 0) return;

    const notKabPrioritas = chosen.filter((i) => !i.isPrioritas);
    if (notKabPrioritas.length > 0) {
      setActionFeedback(
        `Prioritas BPBPK NTB harus dipilih dari daftar 3 Usulan Prioritas Kab/Kota. Terdapat ${notKabPrioritas.length} usulan yang belum berstatus Prioritas Kab/Kota — klik "Tambahkan ke 3 Usulan Prioritas" terlebih dahulu.`
      );
      return;
    }

    const newCandidates = chosen
      .filter((i) => !i.isPrioritasBpbpk)
      .sort((a, b) => (b.skorRc ?? -1) - (a.skorRc ?? -1));

    if (newCandidates.length === 0) {
      setActionFeedback('Semua usulan yang dicentang sudah masuk dalam daftar 10 Prioritas BPBPK NTB.');
      setCheckedIds([]);
      return;
    }

    const existing = items.filter((i) => i.isPrioritas && i.isPrioritasBpbpk);
    if (existing.length + newCandidates.length > 10) {
      setActionFeedback(
        `Maksimal 10 Usulan Prioritas BPBPK NTB terlampaui (saat ini terisi ${existing.length}/10, dipilih ${newCandidates.length} tambahan).`
      );
      return;
    }

    const usedRanks = new Set(existing.map((e) => e.prioritasBpbpkUrutan).filter(Boolean));
    const availableRanks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((r) => !usedRanks.has(r));

    const updates: PrioritasBpbpkUpdateItem[] = newCandidates.map((cand, idx) => ({
      id: cand.id,
      isPrioritasBpbpk: true,
      prioritasBpbpkUrutan: availableRanks[idx] ?? existing.length + idx + 1,
    }));

    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch(updates);
      setCheckedIds([]);
      setActionFeedback(
        `${updates.length} usulan Prioritas Kab/Kota berhasil ditambahkan ke daftar 10 Prioritas BPBPK NTB.`
      );
      navigateToSection('prioritas-bpbpk');
    } finally {
      setSavingBpbpk(false);
    }
  };

  const handleAddSingleBpbpk = async (item: UsulanProgram) => {
    if (!item.isPrioritas) {
      setActionFeedback(
        `"${item.kegiatan}" harus ditetapkan sebagai Prioritas Kab/Kota terlebih dahulu sebelum dipilih ke Prioritas BPBPK NTB.`
      );
      return;
    }
    if (item.isPrioritasBpbpk) return;
    const existing = items.filter((i) => i.isPrioritas && i.isPrioritasBpbpk);
    if (existing.length >= 10) {
      setActionFeedback('Slot 10 Prioritas BPBPK NTB sudah penuh (10/10). Keluarkan salah satu usulan terlebih dahulu.');
      return;
    }

    const usedRanks = new Set(existing.map((e) => e.prioritasBpbpkUrutan).filter(Boolean));
    const nextRank = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((r) => !usedRanks.has(r)) ?? existing.length + 1;

    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch([
        { id: item.id, isPrioritasBpbpk: true, prioritasBpbpkUrutan: nextRank },
      ]);
      setActionFeedback(`"${item.kegiatan}" ditambahkan ke Prioritas BPBPK NTB (#${nextRank}).`);
    } finally {
      setSavingBpbpk(false);
    }
  };

  const handleToggleBpbpk = async (item: UsulanProgram) => {
    if (item.isPrioritasBpbpk) {
      await removeBpbpkIds([item.id]);
    } else {
      await handleAddSingleBpbpk(item);
    }
  };

  const removeBpbpkIds = async (idsToRemove: string[]) => {
    const removeSet = new Set(idsToRemove);
    const updates: PrioritasBpbpkUpdateItem[] = idsToRemove.map((id) => ({
      id,
      isPrioritasBpbpk: false,
      prioritasBpbpkUrutan: null,
    }));

    const remaining = items
      .filter((i) => i.isPrioritasBpbpk && !removeSet.has(i.id))
      .sort((a, b) => (a.prioritasBpbpkUrutan ?? 99) - (b.prioritasBpbpkUrutan ?? 99));

    remaining.forEach((rem, idx) => {
      const nextRank = idx + 1;
      if (rem.prioritasBpbpkUrutan !== nextRank) {
        updates.push({
          id: rem.id,
          isPrioritasBpbpk: true,
          prioritasBpbpkUrutan: nextRank,
        });
      }
    });

    const alsoMpCkIds = items
      .filter((i) => removeSet.has(i.id) && i.isMpCk)
      .map((i) => i.id);

    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch(updates);
      if (alsoMpCkIds.length > 0) {
        await removeMpCkIds(alsoMpCkIds);
      }
      setCheckedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      setActionFeedback(
        alsoMpCkIds.length > 0
          ? `${idsToRemove.length} usulan dikeluarkan dari 10 Prioritas BPBPK NTB (sekaligus MP-CK).`
          : `${idsToRemove.length} usulan dikeluarkan dari 10 Prioritas BPBPK NTB.`
      );
    } finally {
      setSavingBpbpk(false);
    }
  };

  const handleResetAllBpbpk = async () => {
    const current = items.filter((i) => i.isPrioritasBpbpk);
    if (current.length === 0) return;
    const currentMpCk = items.filter((i) => i.isMpCk);
    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch(
        current.map((i) => ({
          id: i.id,
          isPrioritasBpbpk: false,
          prioritasBpbpkUrutan: null,
        }))
      );
      if (currentMpCk.length > 0) {
        await updateUsulanMpCkBatch(
          currentMpCk.map((i) => ({
            id: i.id,
            isMpCk: false,
            mpCkUrutan: null,
          }))
        );
      }
      setActionFeedback(
        currentMpCk.length > 0
          ? 'Daftar 10 Prioritas BPBPK NTB dan MP-CK (6 Usulan) telah direset.'
          : 'Daftar pilihan 10 Prioritas BPBPK NTB telah direset.'
      );
    } finally {
      setSavingBpbpk(false);
    }
  };

  const handleMoveBpbpk = async (itemId: string, direction: 'up' | 'down') => {
    const list = items
      .filter((i) => i.isPrioritasBpbpk)
      .sort((a, b) => {
        const oa = a.prioritasBpbpkUrutan ?? 99;
        const ob = b.prioritasBpbpkUrutan ?? 99;
        if (oa !== ob) return oa - ob;
        return (b.skorRc ?? -1) - (a.skorRc ?? -1);
      });

    const idx = list.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;

    const reordered = [...list];
    const temp = reordered[idx];
    reordered[idx] = reordered[swapIdx];
    reordered[swapIdx] = temp;

    const updates: PrioritasBpbpkUpdateItem[] = reordered.map((item, i) => ({
      id: item.id,
      isPrioritasBpbpk: true,
      prioritasBpbpkUrutan: i + 1,
    }));

    setSavingBpbpk(true);
    try {
      await updateUsulanPrioritasBpbpkBatch(updates);
    } finally {
      setSavingBpbpk(false);
    }
  };

  // --- MP-CK (6 Usulan) Handlers ---
  const handleAutoPickTop6MpCk = async () => {
    const bpbpkPool = items.filter((i) => i.isPrioritas && i.isPrioritasBpbpk);
    if (bpbpkPool.length === 0) {
      setActionFeedback(
        'Belum ada usulan pada daftar 10 Prioritas BPBPK NTB. Pilih 10 Prioritas BPBPK NTB terlebih dahulu sebelum menentukan MP-CK (6 Usulan).'
      );
      return;
    }

    const scored = bpbpkPool
      .filter((i) => i.skorRc !== null && i.skorRc !== undefined)
      .sort((a, b) => {
        const rcDiff = (b.skorRc ?? 0) - (a.skorRc ?? 0);
        if (rcDiff !== 0) return rcDiff;
        const obA = a.prioritasBpbpkUrutan ?? 99;
        const obB = b.prioritasBpbpkUrutan ?? 99;
        if (obA !== obB) return obA - obB;
        return (b.alokasiRp1000 ?? 0) - (a.alokasiRp1000 ?? 0);
      });

    if (scored.length === 0) {
      setActionFeedback(
        'Belum ada usulan 10 Prioritas BPBPK NTB yang memiliki Skor RC. Isi Skor RC (0–100) pada daftar Prioritas BPBPK NTB terlebih dahulu.'
      );
      return;
    }

    const top6 = scored.slice(0, 6);
    const top6Ids = new Set(top6.map((i) => i.id));
    const updates: MpCkUpdateItem[] = [];

    for (const item of items) {
      if (item.isMpCk && !top6Ids.has(item.id)) {
        updates.push({ id: item.id, isMpCk: false, mpCkUrutan: null });
      }
    }

    top6.forEach((item, idx) => {
      const rank = idx + 1;
      if (!item.isMpCk || item.mpCkUrutan !== rank) {
        updates.push({ id: item.id, isMpCk: true, mpCkUrutan: rank });
      }
    });

    if (updates.length === 0) {
      setActionFeedback(
        'Daftar 6 Usulan MP-CK sudah sesuai dengan Skor RC tertinggi dari 10 Prioritas BPBPK NTB.'
      );
      return;
    }

    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch(updates);
      setActionFeedback(
        `${top6.length} usulan dari 10 Prioritas BPBPK NTB dengan Skor RC tertinggi ditetapkan ke MP-CK (6 Usulan).`
      );
    } finally {
      setSavingMpCk(false);
    }
  };

  const handleReorderMpCkByRc = async () => {
    const selected = items
      .filter((i) => i.isPrioritas && i.isPrioritasBpbpk && i.isMpCk)
      .sort((a, b) => {
        const rcDiff = (b.skorRc ?? -1) - (a.skorRc ?? -1);
        if (rcDiff !== 0) return rcDiff;
        return (a.mpCkUrutan ?? 99) - (b.mpCkUrutan ?? 99);
      });

    const updates: MpCkUpdateItem[] = [];
    selected.forEach((item, idx) => {
      const rank = idx + 1;
      if (item.mpCkUrutan !== rank) {
        updates.push({ id: item.id, isMpCk: true, mpCkUrutan: rank });
      }
    });

    if (updates.length === 0) return;
    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch(updates);
      setActionFeedback('Urutan MP-CK (6 Usulan) disusun ulang berdasarkan Skor RC tertinggi.');
    } finally {
      setSavingMpCk(false);
    }
  };

  const handleAddCheckedToMpCk = async () => {
    const selectedSet = new Set(checkedIds);
    const chosen = items.filter((i) => selectedSet.has(i.id));
    if (chosen.length === 0) return;

    const notBpbpk = chosen.filter((i) => !(i.isPrioritas && i.isPrioritasBpbpk));
    if (notBpbpk.length > 0) {
      setActionFeedback(
        `Pilihan MP-CK (6 Usulan) harus dipilih dari daftar 10 Prioritas BPBPK NTB. Terdapat ${notBpbpk.length} usulan yang belum berstatus Prioritas BPBPK NTB — tambahkan ke 10 Prioritas BPBPK NTB terlebih dahulu.`
      );
      return;
    }

    const newCandidates = chosen
      .filter((i) => !i.isMpCk)
      .sort((a, b) => (b.skorRc ?? -1) - (a.skorRc ?? -1));

    if (newCandidates.length === 0) {
      setActionFeedback('Semua usulan yang dicentang sudah masuk dalam daftar MP-CK (6 Usulan).');
      setCheckedIds([]);
      return;
    }

    const existing = items.filter((i) => i.isPrioritas && i.isPrioritasBpbpk && i.isMpCk);
    if (existing.length + newCandidates.length > 6) {
      setActionFeedback(
        `Maksimal 6 Usulan MP-CK terlampaui (saat ini terisi ${existing.length}/6, dipilih ${newCandidates.length} tambahan).`
      );
      return;
    }

    const usedRanks = new Set(existing.map((e) => e.mpCkUrutan).filter(Boolean));
    const availableRanks = [1, 2, 3, 4, 5, 6].filter((r) => !usedRanks.has(r));

    const updates: MpCkUpdateItem[] = newCandidates.map((cand, idx) => ({
      id: cand.id,
      isMpCk: true,
      mpCkUrutan: availableRanks[idx] ?? existing.length + idx + 1,
    }));

    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch(updates);
      setCheckedIds([]);
      setActionFeedback(
        `${updates.length} usulan Prioritas BPBPK NTB berhasil ditambahkan ke daftar MP-CK (6 Usulan).`
      );
      navigateToSection('mp-ck');
    } finally {
      setSavingMpCk(false);
    }
  };

  const handleAddSingleMpCk = async (item: UsulanProgram) => {
    if (!(item.isPrioritas && item.isPrioritasBpbpk)) {
      setActionFeedback(
        `"${item.kegiatan}" harus ditetapkan sebagai 10 Prioritas BPBPK NTB terlebih dahulu sebelum dipilih ke MP-CK (6 Usulan).`
      );
      return;
    }
    if (item.isMpCk) return;
    const existing = items.filter((i) => i.isPrioritas && i.isPrioritasBpbpk && i.isMpCk);
    if (existing.length >= 6) {
      setActionFeedback('Slot MP-CK (6 Usulan) sudah penuh (6/6). Keluarkan salah satu usulan terlebih dahulu.');
      return;
    }

    const usedRanks = new Set(existing.map((e) => e.mpCkUrutan).filter(Boolean));
    const nextRank = [1, 2, 3, 4, 5, 6].find((r) => !usedRanks.has(r)) ?? existing.length + 1;

    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch([
        { id: item.id, isMpCk: true, mpCkUrutan: nextRank },
      ]);
      setActionFeedback(`"${item.kegiatan}" ditambahkan ke MP-CK (#${nextRank}).`);
    } finally {
      setSavingMpCk(false);
    }
  };

  const removeMpCkIds = async (idsToRemove: string[]) => {
    const removeSet = new Set(idsToRemove);
    const updates: MpCkUpdateItem[] = idsToRemove.map((id) => ({
      id,
      isMpCk: false,
      mpCkUrutan: null,
    }));

    const remaining = items
      .filter((i) => i.isMpCk && !removeSet.has(i.id))
      .sort((a, b) => (a.mpCkUrutan ?? 99) - (b.mpCkUrutan ?? 99));

    remaining.forEach((rem, idx) => {
      const nextRank = idx + 1;
      if (rem.mpCkUrutan !== nextRank) {
        updates.push({
          id: rem.id,
          isMpCk: true,
          mpCkUrutan: nextRank,
        });
      }
    });

    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch(updates);
      setCheckedIds((prev) => prev.filter((id) => !removeSet.has(id)));
      setActionFeedback(`${idsToRemove.length} usulan dikeluarkan dari daftar MP-CK (6 Usulan).`);
    } finally {
      setSavingMpCk(false);
    }
  };

  const handleToggleMpCk = async (item: UsulanProgram) => {
    if (item.isMpCk) {
      await removeMpCkIds([item.id]);
    } else {
      await handleAddSingleMpCk(item);
    }
  };

  const handleResetAllMpCk = async () => {
    const current = items.filter((i) => i.isMpCk);
    if (current.length === 0) return;
    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch(
        current.map((i) => ({
          id: i.id,
          isMpCk: false,
          mpCkUrutan: null,
        }))
      );
      setActionFeedback('Daftar pilihan MP-CK (6 Usulan) telah direset.');
    } finally {
      setSavingMpCk(false);
    }
  };

  const handleMoveMpCk = async (itemId: string, direction: 'up' | 'down') => {
    const list = items
      .filter((i) => i.isMpCk)
      .sort((a, b) => {
        const oa = a.mpCkUrutan ?? 99;
        const ob = b.mpCkUrutan ?? 99;
        if (oa !== ob) return oa - ob;
        return (b.skorRc ?? -1) - (a.skorRc ?? -1);
      });

    const idx = list.findIndex((i) => i.id === itemId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= list.length) return;

    const reordered = [...list];
    const temp = reordered[idx];
    reordered[idx] = reordered[swapIdx];
    reordered[swapIdx] = temp;

    const updates: MpCkUpdateItem[] = reordered.map((item, i) => ({
      id: item.id,
      isMpCk: true,
      mpCkUrutan: i + 1,
    }));

    setSavingMpCk(true);
    try {
      await updateUsulanMpCkBatch(updates);
    } finally {
      setSavingMpCk(false);
    }
  };

  const kpi = useMemo(() => {
    const total = items.length;
    const totalAlokasiRp1000 = items.reduce((acc, r) => acc + (r.alokasiRp1000 ?? 0), 0);
    const mappedCount = items.filter((r) => r.latitude !== null && r.longitude !== null).length;
    const usulanBaruCount = items.filter((r) => r.statusUsulan === 'Usulan Baru').length;
    const stokCount = items.filter((r) => r.statusUsulan === 'Stok Program').length;
    const kabCount = new Set(items.map((r) => r.kabupatenKota)).size;
    const prioritasKabCount = items.filter((r) => r.isPrioritas).length;
    const bpbpkCount = items.filter((r) => r.isPrioritas && r.isPrioritasBpbpk).length;
    const mpCkCount = items.filter(
      (r) => r.isPrioritas && r.isPrioritasBpbpk && r.isMpCk
    ).length;
    return {
      total,
      totalAlokasiRp1000,
      mappedCount,
      usulanBaruCount,
      stokCount,
      kabCount,
      prioritasKabCount,
      bpbpkCount,
      mpCkCount,
    };
  }, [items]);

  const navigateToSection = (sectionId: string) => {
    setActiveSection(sectionId);
    setMobileMenuOpen(false);
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  const scrollToForm = () => {
    navigateToSection('input-usulan');
  };

  const [pdfPreviewMenu, setPdfPreviewMenu] = useState<PdfMenuKey | null>(null);
  const [pdfContextOverrides, setPdfContextOverrides] = useState<
    Partial<PdfReportContext>
  >({});

  const pdfReportContext: PdfReportContext = useMemo(
    () => ({
      items,
      userEmail: user?.email ?? null,
      ...pdfContextOverrides,
    }),
    [items, user?.email, pdfContextOverrides]
  );

  const openPdfPreview = (
    menu: PdfMenuKey,
    overrides?: Partial<PdfReportContext>
  ) => {
    if (overrides) {
      setPdfContextOverrides((prev) => ({ ...prev, ...overrides }));
    }
    setPdfPreviewMenu(menu);
  };

  const printMenuPdf = (
    menu: PdfMenuKey,
    overrides?: Partial<PdfReportContext>
  ) => {
    const merged: PdfReportContext = {
      items,
      userEmail: user?.email ?? null,
      ...pdfContextOverrides,
      ...overrides,
    };
    if (overrides) {
      setPdfContextOverrides((prev) => ({ ...prev, ...overrides }));
    }
    const filename = generateAndDownloadMenuPdf(menu, merged);
    setActionFeedback(`File PDF "${filename}" berhasil dibuat dan diunduh.`);
  };

  const sidebarItems = [
    {
      id: 'sebaran-lokasi',
      label: 'Sebaran Lokasi',
      icon: MapPin,
      count: `${kpi.mappedCount}/${kpi.total}`,
    },
    {
      id: 'input-usulan',
      label: 'Input Usulan',
      icon: FilePlus2,
      count: null,
    },
    {
      id: 'rekapitulasi-tabel',
      label: 'Tabel Rekapitulasi',
      icon: Table2,
      count: String(kpi.total),
    },
    {
      id: 'prioritas-kabkota',
      label: 'Prioritas Kab/Kota',
      icon: Star,
      count: `${kpi.prioritasKabCount}/30`,
    },
    {
      id: 'prioritas-bpbpk',
      label: 'Prioritas BPBPK NTB',
      icon: Award,
      count: `${kpi.bpbpkCount}/10`,
    },
    {
      id: 'mp-ck',
      label: 'MP-CK (6 Usulan)',
      icon: BookmarkCheck,
      count: `${kpi.mpCkCount}/6`,
    },
  ];

  return (
    <>
      <div
        className={`min-h-screen flex flex-col bg-slate-50 text-slate-900 ${
          pdfPreviewMenu ? 'print:hidden' : ''
        }`}
      >
      {/* Required Case A Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Unauthenticated Top Bar */}
      {!user && (
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="#top"
              className="text-base sm:text-lg font-bold tracking-tight text-[#0B2D5C] whitespace-nowrap shrink-0"
            >
              KPJM NTB 2028–2029
            </a>
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              disabled={authLoading || !authReady}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5" />
              {authLoading ? 'Menghubungkan...' : 'Masuk Google'}
            </button>
          </div>
        </header>
      )}

      {/* Mobile Header Bar (only when signed in on < md) */}
      {user && (
        <header className="md:hidden bg-white border-b border-slate-200 px-4 h-14 flex items-center justify-between gap-3 sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B2D5C] whitespace-nowrap"
            aria-label="Buka menu navigasi"
          >
            <Menu className="w-5 h-5" />
            <span>KPJM NTB 2028–2029</span>
          </button>
          <button
            type="button"
            onClick={scrollToForm}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Input
          </button>
        </header>
      )}

      {/* Workspace Body: Left Sidebar + Right Main Column when signed in */}
      <div className="flex-1 flex min-w-0">
        {user && (
          <>
            {mobileMenuOpen && (
              <div
                className="fixed inset-0 bg-slate-900/40 z-40 md:hidden"
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
              />
            )}

            <aside
              className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 shrink-0 ${
                mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
              }`}
            >
              <div className="flex flex-col min-h-0 flex-1">
                {/* Brand Header */}
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <a
                      href="#top"
                      onClick={() => setMobileMenuOpen(false)}
                      className="block text-base font-bold tracking-tight text-[#0B2D5C] whitespace-nowrap"
                    >
                      KPJM NTB 2028–2029
                    </a>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Provinsi Nusa Tenggara Barat
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="md:hidden p-1 text-slate-500 hover:text-slate-900 rounded"
                    aria-label="Tutup menu"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Primary Quick Action */}
                <div className="p-4 border-b border-slate-100">
                  <button
                    type="button"
                    onClick={scrollToForm}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Input Usulan Baru
                  </button>
                </div>

                {/* Left Navigation Menu */}
                <nav
                  aria-label="Navigasi Utama"
                  className="flex-1 px-3 py-3 space-y-1 overflow-y-auto"
                >
                  <div className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Menu Utama
                  </div>
                  {sidebarItems.map((nav) => {
                    const Icon = nav.icon;
                    const isActive = activeSection === nav.id;
                    return (
                      <button
                        key={nav.id}
                        type="button"
                        onClick={() => navigateToSection(nav.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs font-medium rounded-md transition-colors text-left ${
                          isActive
                            ? 'bg-[#0B2D5C] text-white'
                            : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{nav.label}</span>
                        </span>
                        {nav.count !== null && (
                          <span
                            className={`font-mono tabular-nums text-[11px] shrink-0 ${
                              isActive ? 'text-blue-100' : 'text-slate-400'
                            }`}
                          >
                            {nav.count}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <div className="pt-3 mt-3 border-t border-slate-200 space-y-1.5">
                    <div className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Dokumen PDF
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        openPdfPreview(
                          (activeSection as PdfMenuKey) || 'rekapitulasi-tabel'
                        );
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0B2D5C] rounded-md transition-colors text-left"
                    >
                      <FileText className="w-4 h-4 shrink-0 text-[#0B2D5C]" />
                      <span className="truncate">Preview PDF Menu</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        printMenuPdf(
                          (activeSection as PdfMenuKey) || 'rekapitulasi-tabel'
                        );
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-[#0B2D5C] rounded-md transition-colors text-left"
                    >
                      <Printer className="w-4 h-4 shrink-0 text-[#0B2D5C]" />
                      <span className="truncate">Cetak PDF Menu Aktif</span>
                    </button>
                  </div>
                </nav>
              </div>

              {/* Sidebar Footer: Account & Logout */}
              <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-2.5">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500">Akun Terhubung</div>
                  <div
                    className="text-xs font-medium text-slate-800 truncate"
                    title={user.email ?? undefined}
                  >
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Keluar
                </button>
              </div>
            </aside>
          </>
        )}

        {/* Right Main Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          <main
            id="top"
            className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 space-y-6 ${
              user ? 'max-w-[1360px]' : 'max-w-[1440px]'
            }`}
          >
        {!authReady ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-600">
            Memeriksa sesi autentikasi...
          </div>
        ) : !user ? (
          /* Institutional Sign-In Workspace Gate */
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="text-xs font-medium text-slate-500">
                    Provinsi Nusa Tenggara Barat · TA. 2028–2029
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                    Input Data Usulan Program &amp; Sebaran Titik Lokasi KPJM NTB
                  </h1>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                    Sistem pencatatan dan pemetaan usulan infrastruktur permukiman berbasis format
                    resmi Tabel 1 Rekapitulasi Usulan Program TA. 2028–2029. Dilengkapi impor 70
                    usulan awal dokumen KPJM NTB, penentuan titik koordinat via Google Maps, dan
                    ekspor CSV terstruktur.
                  </p>
                </div>

                <div className="space-y-3">
                  {authError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                      {authError}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleGoogleLogin()}
                    disabled={authLoading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B2D5C] rounded-md hover:bg-[#092348] disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4" />
                    {authLoading ? 'Membuka Masuk Google...' : 'Masuk dengan Akun Google'}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-slate-50 border-t lg:border-t-0 lg:border-l border-slate-200 p-8 sm:p-10 flex flex-col justify-center space-y-5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Cakupan Sektor Tabel 1 KPJM NTB
                </h2>
                <div className="divide-y divide-slate-200 border-y border-slate-200">
                  {KATEGORI_LIST.map((kat) => (
                    <div key={kat.kode} className="py-3.5 flex items-start gap-3">
                      <span
                        className="w-2.5 h-2.5 rounded-sm mt-1.5 shrink-0"
                        style={{ backgroundColor: kat.pinColor }}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-sm font-medium text-slate-900">
                          {kat.kode}. {kat.nama}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {kat.kode === 'A'
                            ? 'Pembangunan & rehabilitasi IPLT, TPA, dan TPST kabupaten/kota'
                            : kat.kode === 'B'
                            ? 'Pembangunan, perluasan, dan optimalisasi SPAM, IPA, serta jaringan perpipaan'
                            : 'Penataan kawasan strategis, ekowisata, pusaka kota, dan agrowisata'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <MapPin className="w-4 h-4 text-[#0B2D5C] shrink-0" />
                  <span>
                    Terintegrasi dengan peta sebaran koordinat Pulau Lombok &amp; Pulau Sumbawa
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Authenticated Workspace */
          <>
            {/* Workspace Context Sub-Header */}
            <div className="pb-2 border-b border-slate-200">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Rekapitulasi Input Usulan Program &amp; Sebaran Lokasi KPJM NTB
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Provinsi Nusa Tenggara Barat · TA. 2028–2029 · Sinkronisasi Data Infrastruktur Permukiman
              </p>
            </div>

            {/* 4-Column KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500 font-medium">Total Usulan Program</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {kpi.total}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  <span className="font-mono tabular-nums">{kpi.usulanBaruCount}</span> Usulan Baru ·{' '}
                  <span className="font-mono tabular-nums">{kpi.stokCount}</span> Stok Program
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500 font-medium">
                  Total Alokasi Terinput
                </div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0B2D5C]">
                  {formatRupiahFullFromRp1000(kpi.totalAlokasiRp1000)}
                </div>
                <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                  {kpi.totalAlokasiRp1000.toLocaleString('id-ID')} (Rp.1000)
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500 font-medium">
                  Titik Lokasi Terpetakan
                </div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-700">
                  {kpi.mappedCount} / {kpi.total}
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  {kpi.total > 0
                    ? `${Math.round((kpi.mappedCount / kpi.total) * 100)}% memiliki koordinat`
                    : 'Siap menerima data koordinat'}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <div className="text-xs text-slate-500 font-medium">Cakupan Wilayah NTB</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {kpi.kabCount} Kab/Kota
                </div>
                <div className="mt-1 text-xs text-slate-600">
                  Lombok · Sumbawa · Dompu · Bima
                </div>
              </div>
            </div>

            {actionFeedback && (
              <div className="px-4 py-3 bg-blue-50 border border-blue-200 rounded-md flex items-center justify-between gap-3 text-xs text-blue-950">
                <span>{actionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setActionFeedback(null)}
                  className="text-blue-800 hover:underline font-medium shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Map Distribution Section */}
            <SebaranLokasiMap
              items={items}
              selectedItem={selectedItem}
              pickedCoords={pickedCoords}
              isPickingOnMap={isPickingOnMap}
              pinningRow={pinningRow}
              batchResolving={batchResolving}
              batchProgressText={batchProgressText}
              onSelectItem={(item) => setSelectedItem(item)}
              onMapPick={(coords) => void handleMapPick(coords)}
              onCancelPick={() => {
                setIsPickingOnMap(false);
                setPinningRow(null);
              }}
              onEditItem={(item) => {
                setEditingItem(item);
                scrollToForm();
              }}
              onBatchGeocodeNext={handleBatchGeocodeNext}
              onPlacesReady={(lib) => {
                placesLibRef.current = lib;
              }}
              onPreviewPdf={(filteredMapItems, mapFilterLabel) =>
                openPdfPreview('sebaran-lokasi', {
                  filteredMapItems,
                  mapFilterLabel,
                })
              }
              onPrintPdf={(filteredMapItems, mapFilterLabel) =>
                printMenuPdf('sebaran-lokasi', {
                  filteredMapItems,
                  mapFilterLabel,
                })
              }
            />

            {/* Input Data Usulan Form */}
            <UsulanFormPanel
              editingItem={editingItem}
              pickedCoords={pickedCoords}
              isPickingOnMap={isPickingOnMap}
              onTogglePickOnMap={() => {
                setPinningRow(null);
                setIsPickingOnMap((prev) => {
                  const next = !prev;
                  if (next) {
                    document
                      .getElementById('sebaran-lokasi')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }
                  return next;
                });
              }}
              onClearEditing={() => {
                setEditingItem(null);
                setPickedCoords(null);
              }}
              onSubmit={handleSubmitForm}
              onPlacesQuotaError={() => setMapsQuotaExceeded(true)}
              onPreviewPdf={(formDraft, isEditingForm) =>
                openPdfPreview('input-usulan', { formDraft, isEditingForm })
              }
              onPrintPdf={(formDraft, isEditingForm) =>
                printMenuPdf('input-usulan', { formDraft, isEditingForm })
              }
            />

            {/* Tabel 1 Rekapitulasi Usulan Program */}
            <UsulanTable
              items={items}
              loading={loadingItems}
              seededPdf2028={seededPdf2028}
              importingSeed={importingSeed}
              resolvingId={resolvingId}
              savingPrioritas={savingPrioritas}
              savingBpbpk={savingBpbpk}
              savingMpCk={savingMpCk}
              selectedId={selectedItem?.id ?? null}
              checkedIds={checkedIds}
              filterKabupaten={tableKabFilter}
              onFilterKabupatenChange={setTableKabFilter}
              onToggleCheck={handleToggleCheck}
              onToggleCheckMany={handleToggleCheckMany}
              onClearChecked={() => setCheckedIds([])}
              onAddCheckedToPrioritas={handleAddCheckedToPrioritas}
              onRemoveCheckedFromPrioritas={() =>
                removePrioritasIds(
                  items
                    .filter((i) => checkedIds.includes(i.id) && i.isPrioritas)
                    .map((i) => i.id)
                )
              }
              onAddCheckedToBpbpk={handleAddCheckedToBpbpk}
              onRemoveCheckedFromBpbpk={() =>
                removeBpbpkIds(
                  items
                    .filter((i) => checkedIds.includes(i.id) && i.isPrioritasBpbpk)
                    .map((i) => i.id)
                )
              }
              onAddCheckedToMpCk={handleAddCheckedToMpCk}
              onRemoveCheckedFromMpCk={() =>
                removeMpCkIds(
                  items
                    .filter((i) => checkedIds.includes(i.id) && i.isMpCk)
                    .map((i) => i.id)
                )
              }
              onImportSeed={handleImportSeed}
              onSelectItem={(item) => {
                setSelectedItem(item);
                if (item.latitude !== null && item.longitude !== null) {
                  navigateToSection('sebaran-lokasi');
                }
              }}
              onEditItem={(item) => {
                setEditingItem(item);
                scrollToForm();
              }}
              onDeleteItem={handleDeleteItem}
              onGeocodeItem={handleGeocodeItem}
              onPinOnMapForItem={(item) => {
                setIsPickingOnMap(false);
                setPinningRow(item);
                navigateToSection('sebaran-lokasi');
              }}
              onPreviewPdf={(filteredTableItems, tableFilterLabel) =>
                openPdfPreview('rekapitulasi-tabel', {
                  filteredTableItems,
                  tableFilterLabel,
                })
              }
              onPrintPdf={(filteredTableItems, tableFilterLabel) =>
                printMenuPdf('rekapitulasi-tabel', {
                  filteredTableItems,
                  tableFilterLabel,
                })
              }
            />

            {/* 3 Usulan Prioritas Masing-Masing Kab/Kota */}
            <UsulanPrioritasPanel
              items={items}
              savingPrioritas={savingPrioritas}
              savingBpbpk={savingBpbpk}
              onRemovePrioritas={(item) => removePrioritasIds([item.id])}
              onMovePrioritas={handleMovePrioritas}
              onToggleBpbpk={handleToggleBpbpk}
              onUpdateSkorRc={handleUpdateSkorRc}
              onSelectItemForMap={(item) => {
                setSelectedItem(item);
                navigateToSection('sebaran-lokasi');
              }}
              onJumpToTableForKabupaten={(kab) => {
                setTableKabFilter(kab);
                navigateToSection('rekapitulasi-tabel');
              }}
              onPreviewPdf={(visibleKabupatenList, kabFilterLabel) =>
                openPdfPreview('prioritas-kabkota', {
                  visibleKabupatenList,
                  kabFilterLabel,
                })
              }
              onPrintPdf={(visibleKabupatenList, kabFilterLabel) =>
                printMenuPdf('prioritas-kabkota', {
                  visibleKabupatenList,
                  kabFilterLabel,
                })
              }
            />

            {/* 10 Usulan Prioritas BPBPK NTB Berdasarkan Skor RC */}
            <UsulanPrioritasBpbpkPanel
              items={items}
              savingBpbpk={savingBpbpk}
              savingMpCk={savingMpCk}
              onAutoPickTop10ByRc={handleAutoPickTop10ByRc}
              onReorderByRc={handleReorderBpbpkByRc}
              onAddSingleBpbpk={handleAddSingleBpbpk}
              onRemoveBpbpk={(item) => removeBpbpkIds([item.id])}
              onResetAllBpbpk={handleResetAllBpbpk}
              onMoveBpbpk={handleMoveBpbpk}
              onToggleMpCk={handleToggleMpCk}
              onUpdateSkorRc={handleUpdateSkorRc}
              onSelectItemForMap={(item) => {
                setSelectedItem(item);
                navigateToSection('sebaran-lokasi');
              }}
              onJumpToKabPrioritas={() => {
                navigateToSection('prioritas-kabkota');
              }}
              onPreviewPdf={() => openPdfPreview('prioritas-bpbpk')}
              onPrintPdf={() => printMenuPdf('prioritas-bpbpk')}
            />

            {/* MP-CK — 6 Usulan Program Terpilih */}
            <UsulanMpCkPanel
              items={items}
              savingMpCk={savingMpCk}
              onAutoPickTop6MpCk={handleAutoPickTop6MpCk}
              onReorderMpCkByRc={handleReorderMpCkByRc}
              onAddSingleMpCk={handleAddSingleMpCk}
              onRemoveMpCk={(item) => removeMpCkIds([item.id])}
              onResetAllMpCk={handleResetAllMpCk}
              onMoveMpCk={handleMoveMpCk}
              onUpdateSkorRc={handleUpdateSkorRc}
              onSelectItemForMap={(item) => {
                setSelectedItem(item);
                navigateToSection('sebaran-lokasi');
              }}
              onJumpToBpbpk={() => {
                navigateToSection('prioritas-bpbpk');
              }}
              onPreviewPdf={() => openPdfPreview('mp-ck')}
              onPrintPdf={() => printMenuPdf('mp-ck')}
            />
          </>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 mt-10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>KPJM NTB — Sistem Input Usulan Program &amp; Sebaran Lokasi TA. 2028–2029</span>
          <span>Provinsi Nusa Tenggara Barat</span>
        </div>
      </footer>
        </div>
      </div>
    </div>

      {pdfPreviewMenu && (
        <PdfPreviewModal
          initialMenu={pdfPreviewMenu}
          context={pdfReportContext}
          onClose={() => setPdfPreviewMenu(null)}
          onDownloaded={(filename) =>
            setActionFeedback(`File PDF "${filename}" berhasil dibuat dan diunduh.`)
          }
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <APIProvider
        apiKey={MAPS_API_KEY}
        libraries={['marker', 'places']}
        language="id"
        region="ID"
      >
        <WorkspaceApp />
      </APIProvider>
    </ErrorBoundary>
  );
}
