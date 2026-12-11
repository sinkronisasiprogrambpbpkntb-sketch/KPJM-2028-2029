import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { KPJM_NTB_PDF_SEED } from '../data/kpjmPdfSeed';
import {
  FIELD_LIMITS,
  getKategoriNama,
  KoordinatSumber,
  UsulanFormValues,
  UsulanProgram,
} from '../types/usulan';
import { db, handleFirestoreError, OperationType } from './firebase';

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  // Support Indonesian decimal/thousand entry gracefully if user types 11,32 or 51.354
  let normalized = cleaned;
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',')) {
    normalized = normalized.replace(',', '.');
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function buildSanitizedUsulanPayload(
  values: UsulanFormValues,
  ownerId: string
): Omit<UsulanProgram, 'id' | 'createdAt' | 'updatedAt'> {
  const parsedLat = parseOptionalNumber(values.latitude);
  const parsedLng = parseOptionalNumber(values.longitude);
  const hasValidCoords =
    parsedLat !== null &&
    parsedLng !== null &&
    parsedLat >= FIELD_LIMITS.latMin &&
    parsedLat <= FIELD_LIMITS.latMax &&
    parsedLng >= FIELD_LIMITS.lngMin &&
    parsedLng <= FIELD_LIMITS.lngMax;

  const parsedVolume = parseOptionalNumber(values.volume);
  const parsedAlokasi = parseOptionalNumber(values.alokasiRp1000);
  const parsedSkorRc = parseOptionalNumber(values.skorRc);
  const validSkorRc =
    parsedSkorRc !== null &&
    parsedSkorRc >= FIELD_LIMITS.skorRcMin &&
    parsedSkorRc <= FIELD_LIMITS.skorRcMax
      ? Number(parsedSkorRc.toFixed(2))
      : null;

  const sumber: KoordinatSumber = hasValidCoords
    ? values.koordinatSumber === 'belum_dipetakan'
      ? 'manual_gps'
      : values.koordinatSumber
    : 'belum_dipetakan';

  return {
    ownerId,
    kategoriKode: values.kategoriKode,
    kategoriNama: clampString(getKategoriNama(values.kategoriKode), 120),
    noUrut: clampString(values.noUrut || '1.', FIELD_LIMITS.noUrutMax),
    kegiatan: clampString(values.kegiatan, FIELD_LIMITS.kegiatanMax),
    kabupatenKota: clampString(values.kabupatenKota, FIELD_LIMITS.kabupatenKotaMax),
    lokasi: clampString(values.lokasi, FIELD_LIMITS.lokasiMax),
    volume: parsedVolume !== null && parsedVolume >= 0 ? parsedVolume : null,
    satuan: clampString(values.satuan, FIELD_LIMITS.satuanMax),
    alokasiRp1000:
      parsedAlokasi !== null && parsedAlokasi >= 0 ? Math.round(parsedAlokasi) : null,
    tahunPengusulan: values.tahunPengusulan,
    statusUsulan: values.statusUsulan,
    skorRc: validSkorRc,
    latitude: hasValidCoords ? Number(parsedLat.toFixed(6)) : null,
    longitude: hasValidCoords ? Number(parsedLng.toFixed(6)) : null,
    koordinatSumber: sumber,
    catatanLokasi: clampString(values.catatanLokasi, FIELD_LIMITS.catatanLokasiMax),
  };
}

export async function ensureUserPrivateProfile(
  uid: string,
  displayName: string | null,
  email: string | null
): Promise<{ seededPdf2028: boolean }> {
  const profileRef = doc(db, 'users', uid, 'private', 'profile');
  const path = `users/${uid}/private/profile`;
  try {
    const snap = await getDoc(profileRef);
    if (snap.exists()) {
      const data = snap.data();
      return { seededPdf2028: Boolean(data.seededPdf2028) };
    }
    await setDoc(profileRef, {
      uid,
      displayName: clampString(displayName || '', 120),
      email: clampString(email || '', 180),
      seededPdf2028: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { seededPdf2028: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeUsulanByOwner(
  uid: string,
  onData: (items: UsulanProgram[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'usulan';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: UsulanProgram[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          ownerId: String(raw.ownerId ?? ''),
          kategoriKode: (raw.kategoriKode as UsulanProgram['kategoriKode']) ?? 'A',
          kategoriNama: String(raw.kategoriNama ?? ''),
          noUrut: String(raw.noUrut ?? '1.'),
          kegiatan: String(raw.kegiatan ?? ''),
          kabupatenKota: String(raw.kabupatenKota ?? ''),
          lokasi: String(raw.lokasi ?? ''),
          volume: typeof raw.volume === 'number' ? raw.volume : null,
          satuan: String(raw.satuan ?? ''),
          alokasiRp1000: typeof raw.alokasiRp1000 === 'number' ? raw.alokasiRp1000 : null,
          tahunPengusulan: (raw.tahunPengusulan as UsulanProgram['tahunPengusulan']) ?? 2028,
          statusUsulan: (raw.statusUsulan as UsulanProgram['statusUsulan']) ?? 'Usulan Baru',
          latitude: typeof raw.latitude === 'number' ? raw.latitude : null,
          longitude: typeof raw.longitude === 'number' ? raw.longitude : null,
          koordinatSumber: (raw.koordinatSumber as KoordinatSumber) ?? 'belum_dipetakan',
          catatanLokasi: String(raw.catatanLokasi ?? ''),
          isPrioritas: Boolean(raw.isPrioritas),
          prioritasUrutan:
            raw.prioritasUrutan === 1 || raw.prioritasUrutan === 2 || raw.prioritasUrutan === 3
              ? raw.prioritasUrutan
              : null,
          skorRc: typeof raw.skorRc === 'number' ? raw.skorRc : null,
          isPrioritasBpbpk: Boolean(raw.isPrioritasBpbpk),
          prioritasBpbpkUrutan:
            typeof raw.prioritasBpbpkUrutan === 'number' &&
            Number.isInteger(raw.prioritasBpbpkUrutan) &&
            raw.prioritasBpbpkUrutan >= 1 &&
            raw.prioritasBpbpkUrutan <= 10
              ? raw.prioritasBpbpkUrutan
              : null,
          isMpCk: Boolean(raw.isMpCk),
          mpCkUrutan:
            typeof raw.mpCkUrutan === 'number' &&
            Number.isInteger(raw.mpCkUrutan) &&
            raw.mpCkUrutan >= 1 &&
            raw.mpCkUrutan <= 6
              ? raw.mpCkUrutan
              : null,
          createdAt: raw.createdAt,
          updatedAt: raw.updatedAt,
        };
      });

      const orderMap: Record<string, number> = { A: 1, B: 2, C: 3 };
      items.sort((a, b) => {
        const sectorDiff = (orderMap[a.kategoriKode] ?? 9) - (orderMap[b.kategoriKode] ?? 9);
        if (sectorDiff !== 0) return sectorDiff;
        const numA = Number.parseInt(a.noUrut, 10);
        const numB = Number.parseInt(b.noUrut, 10);
        if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
          return numA - numB;
        }
        const kabDiff = a.kabupatenKota.localeCompare(b.kabupatenKota, 'id');
        if (kabDiff !== 0) return kabDiff;
        return a.kegiatan.localeCompare(b.kegiatan, 'id');
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (err) {
        if (onError && err instanceof Error) {
          onError(err);
        } else {
          throw err;
        }
      }
    }
  );
}

export async function createUsulan(
  values: UsulanFormValues,
  ownerId: string
): Promise<string> {
  const colRef = collection(db, 'usulan');
  const newDocRef = doc(colRef);
  const path = `usulan/${newDocRef.id}`;
  const payload = buildSanitizedUsulanPayload(values, ownerId);

  try {
    await setDoc(newDocRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newDocRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUsulan(
  usulanId: string,
  values: UsulanFormValues,
  ownerId: string
): Promise<void> {
  const docRef = doc(db, 'usulan', usulanId);
  const path = `usulan/${usulanId}`;
  const sanitized = buildSanitizedUsulanPayload(values, ownerId);

  try {
    await updateDoc(docRef, {
      kategoriKode: sanitized.kategoriKode,
      kategoriNama: sanitized.kategoriNama,
      noUrut: sanitized.noUrut,
      kegiatan: sanitized.kegiatan,
      kabupatenKota: sanitized.kabupatenKota,
      lokasi: sanitized.lokasi,
      volume: sanitized.volume,
      satuan: sanitized.satuan,
      alokasiRp1000: sanitized.alokasiRp1000,
      tahunPengusulan: sanitized.tahunPengusulan,
      statusUsulan: sanitized.statusUsulan,
      skorRc: sanitized.skorRc ?? null,
      latitude: sanitized.latitude,
      longitude: sanitized.longitude,
      koordinatSumber: sanitized.koordinatSumber,
      catatanLokasi: sanitized.catatanLokasi,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUsulanCoordinates(
  usulanId: string,
  latitude: number,
  longitude: number,
  koordinatSumber: Exclude<KoordinatSumber, 'belum_dipetakan'>,
  catatanLokasi?: string
): Promise<void> {
  const docRef = doc(db, 'usulan', usulanId);
  const path = `usulan/${usulanId}`;

  try {
    const updatePayload: Record<string, unknown> = {
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      koordinatSumber,
      updatedAt: serverTimestamp(),
    };
    if (catatanLokasi !== undefined) {
      updatePayload.catatanLokasi = clampString(catatanLokasi, FIELD_LIMITS.catatanLokasiMax);
    }
    await updateDoc(docRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUsulan(usulanId: string): Promise<void> {
  const docRef = doc(db, 'usulan', usulanId);
  const path = `usulan/${usulanId}`;
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface PrioritasUpdateItem {
  id: string;
  isPrioritas: boolean;
  prioritasUrutan: 1 | 2 | 3 | null;
}

export async function updateUsulanPrioritasBatch(
  updates: PrioritasUpdateItem[]
): Promise<void> {
  if (updates.length === 0) return;
  const chunkSize = 40;
  try {
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const upd of chunk) {
        const docRef = doc(db, 'usulan', upd.id);
        batch.update(docRef, {
          isPrioritas: upd.isPrioritas,
          prioritasUrutan: upd.prioritasUrutan,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'usulan');
  }
}

export interface PrioritasBpbpkUpdateItem {
  id: string;
  isPrioritasBpbpk: boolean;
  prioritasBpbpkUrutan: number | null;
}

export async function updateUsulanPrioritasBpbpkBatch(
  updates: PrioritasBpbpkUpdateItem[]
): Promise<void> {
  if (updates.length === 0) return;
  const chunkSize = 40;
  try {
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const upd of chunk) {
        const docRef = doc(db, 'usulan', upd.id);
        batch.update(docRef, {
          isPrioritasBpbpk: upd.isPrioritasBpbpk,
          prioritasBpbpkUrutan: upd.prioritasBpbpkUrutan,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'usulan');
  }
}

export interface MpCkUpdateItem {
  id: string;
  isMpCk: boolean;
  mpCkUrutan: number | null;
}

export async function updateUsulanMpCkBatch(updates: MpCkUpdateItem[]): Promise<void> {
  if (updates.length === 0) return;
  const chunkSize = 40;
  try {
    for (let i = 0; i < updates.length; i += chunkSize) {
      const chunk = updates.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const upd of chunk) {
        const docRef = doc(db, 'usulan', upd.id);
        batch.update(docRef, {
          isMpCk: upd.isMpCk,
          mpCkUrutan: upd.mpCkUrutan,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'usulan');
  }
}

export async function updateUsulanSkorRc(
  usulanId: string,
  skorRc: number | null
): Promise<void> {
  const docRef = doc(db, 'usulan', usulanId);
  const path = `usulan/${usulanId}`;
  const cleanVal =
    skorRc !== null &&
    Number.isFinite(skorRc) &&
    skorRc >= FIELD_LIMITS.skorRcMin &&
    skorRc <= FIELD_LIMITS.skorRcMax
      ? Number(skorRc.toFixed(2))
      : null;

  try {
    await updateDoc(docRef, {
      skorRc: cleanVal,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function importPdfSeedBatch(uid: string): Promise<number> {
  const chunkSize = 40;
  let totalImported = 0;

  try {
    for (let i = 0; i < KPJM_NTB_PDF_SEED.length; i += chunkSize) {
      const chunk = KPJM_NTB_PDF_SEED.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const docRef = doc(collection(db, 'usulan'));
        batch.set(docRef, {
          ownerId: uid,
          kategoriKode: item.kategoriKode,
          kategoriNama: getKategoriNama(item.kategoriKode),
          noUrut: item.noUrut,
          kegiatan: clampString(item.kegiatan, FIELD_LIMITS.kegiatanMax),
          kabupatenKota: clampString(item.kabupatenKota, FIELD_LIMITS.kabupatenKotaMax),
          lokasi: clampString(item.lokasi, FIELD_LIMITS.lokasiMax),
          volume: item.volume,
          satuan: clampString(item.satuan, FIELD_LIMITS.satuanMax),
          alokasiRp1000: item.alokasiRp1000,
          tahunPengusulan: item.tahunPengusulan,
          statusUsulan: item.statusUsulan,
          latitude: null,
          longitude: null,
          koordinatSumber: 'belum_dipetakan',
          catatanLokasi: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        totalImported += 1;
      }
      await batch.commit();
    }

    const profileRef = doc(db, 'users', uid, 'private', 'profile');
    await updateDoc(profileRef, {
      seededPdf2028: true,
      updatedAt: serverTimestamp(),
    });
    return totalImported;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'usulan');
  }
}

export async function ensureSeedSupplementTpstRaberas(uid: string): Promise<boolean> {
  const docId = `seed_tpst_raberas_${uid}`;
  const docRef = doc(db, 'usulan', docId);
  const path = `usulan/${docId}`;
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return false;
    }
    await setDoc(docRef, {
      ownerId: uid,
      kategoriKode: 'A',
      kategoriNama: getKategoriNama('A'),
      noUrut: '7.',
      kegiatan: 'Pembangunan TPST Raberas',
      kabupatenKota: 'Kab. Sumbawa',
      lokasi: 'Kelurahan Seketeng Kecamatan Sumbawa',
      volume: 58904,
      satuan: 'KK',
      alokasiRp1000: 33000000,
      tahunPengusulan: 2028,
      statusUsulan: 'Stok Program',
      latitude: null,
      longitude: null,
      koordinatSumber: 'belum_dipetakan',
      catatanLokasi: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

