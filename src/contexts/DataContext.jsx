import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { supabase, SUPABASE_SCHEMA } from '../lib/supabase';
import {
  getFinanceCollectedAmount,
  getPendingAmount,
  getRemainingDue,
  isFinanceValidationPending,
  isVersementPending,
} from '../lib/finance';
import { useAuth } from './AuthContext';
import { isInSecretariatScope } from '../lib/secretariat';
import { isExcluScientifique } from '../lib/scientifique';
import { DataContext } from './data-context';

const DATA_CACHE_KEY = 'sefimap-data-cache-v2';
const DATA_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

function readDataCache() {
  try {
    const raw = sessionStorage.getItem(DATA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > DATA_CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDataCache(payload) {
  try {
    sessionStorage.setItem(DATA_CACHE_KEY, JSON.stringify({ ...payload, savedAt: Date.now() }));
  } catch {
    // quota dépassé : ignorer silencieusement
  }
}

function clearDataCache() {
  try {
    sessionStorage.removeItem(DATA_CACHE_KEY);
  } catch {
    // ignore
  }
}

async function fetchAllInscriptions() {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('inscriptions')
      .select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < pageSize) return { data: rows, error: null };
  }
}

function hydrateRelations(rawInscriptions, rawPaiements, rawNotes, chefs, classesList) {
  const chefById = new Map(chefs.map(c => [c.id, c]));
  const classeById = new Map(classesList.map(c => [c.id, c]));

  const nextInscriptions = rawInscriptions.map(i => ({
    ...i,
    chef_quartier: i.chef_quartier_id ? (chefById.get(i.chef_quartier_id) ?? null) : null,
  }));
  const inscById = new Map(nextInscriptions.map(i => [i.id, i]));

  const nextPaiements = rawPaiements.map(p => ({
    ...p,
    inscription: p.inscription_id ? (inscById.get(p.inscription_id) ?? null) : null,
  }));

  const nextNotes = rawNotes.map(n => ({
    ...n,
    inscription: n.inscription_id ? (inscById.get(n.inscription_id) ?? null) : null,
    classe: n.classe_id ? (classeById.get(n.classe_id) ?? null) : null,
  }));

  return { nextInscriptions, nextPaiements, nextNotes };
}

function buildStats(inscriptions, paiements) {
  const safeInscriptions = Array.isArray(inscriptions) ? inscriptions : [];
  const safePaiements = Array.isArray(paiements) ? paiements : [];

  // Pour les stats générales du secrétariat, ne compter que les inscriptions
  // visibles (cf. src/lib/secretariat.js)
  const inscriptionsVisiblesSecretariat = safeInscriptions.filter(i => {
    return isInSecretariatScope(i);
  });

  const totalInscriptions = inscriptionsVisiblesSecretariat.length;
  const inscriptionsValidees = inscriptionsVisiblesSecretariat.filter(i => i?.statut === 'valide').length;
  const inscriptionsEnAttente = inscriptionsVisiblesSecretariat.filter(i => i?.statut === 'en_attente').length;
  const hommes = inscriptionsVisiblesSecretariat.filter(i => i?.sexe === 'homme').length;
  const femmes = inscriptionsVisiblesSecretariat.filter(i => i?.sexe === 'femme').length;

  const totalCollecte = safeInscriptions.reduce((acc, i) => acc + getFinanceCollectedAmount(i), 0);
  const paiementsEnAttente = safeInscriptions.filter(i => isFinanceValidationPending(i)).length;
  // Soldé/partiel = état de la dette (déclaré + reste), indépendant de la réception en caisse.
  const paiementsPartiels = safeInscriptions.filter(i =>
    getRemainingDue(i) > 0 &&
    (i?.montant_total_paye || 0) > 0
  ).length;
  const paiementsComplets = safeInscriptions.filter(i =>
    getRemainingDue(i) === 0 &&
    (i?.montant_total_paye || 0) > 0
  ).length;
  // Caisse : dehors (attente) vs dedans (reçu).
  const versementsEnAttente = safePaiements.filter(p => isVersementPending(p)).length;
  const montantDehors = safeInscriptions.reduce((acc, i) => acc + getPendingAmount(i), 0);

  return {
    totalInscriptions,
    inscriptionsValidees,
    inscriptionsEnAttente,
    hommes,
    femmes,
    totalCollecte,
    montantDedans: totalCollecte,
    montantDehors,
    versementsEnAttente,
    paiementsEnAttente,
    paiementsPartiels,
    paiementsComplets,
  };
}

/**
 * DataProvider: API attendue par les pages (Dashboard/Finance/Scientifique/Secrétariat)
 * - pas d'auth Supabase, mais CRUD Supabase reste actif
 */
export function DataProvider({ children }) {
  const { isAuthenticated } = useAuth();

  const [inscriptions, setInscriptions] = useState([]);
  const [paiements, setPaiements] = useState([]);
  const [dortoirs, setDortoirs] = useState([]);
  const [classes, setClasses] = useState([]);
  const [chefsQuartier, setChefsQuartier] = useState([]);
  const [notesExamens, setNotesExamens] = useState([]);
  const [configCapaciteClasses, setConfigCapaciteClasses] = useState([]);
  const [configSeuilsNiveaux, setConfigSeuilsNiveaux] = useState([]);
  const [stats, setStats] = useState(() => buildStats([], []));
  const [lastUpdate, setLastUpdate] = useState(null);
  // Dernier versement arrivé en caisse (notif temps réel, consommé par la finance).
  const [caisseEvent, setCaisseEvent] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const mountedRef = useRef(true);
  const pollingRef = useRef(null);
  const isLoadingRef = useRef(false);
  const reloadQueuedRef = useRef(false);
  const refDataRef = useRef({ chefs: [], classes: [], notes: [] });
  const liveDataRef = useRef({ inscriptions: [], paiements: [] });

  const applyHydratedState = useCallback((rawInscriptions, rawPaiements, rawNotes, nextChefs, nextClasses, nextDortoirs, nextConfig, nextSeuils) => {
    refDataRef.current = { chefs: nextChefs, classes: nextClasses, notes: rawNotes };
    const { nextInscriptions, nextPaiements, nextNotes } = hydrateRelations(
      rawInscriptions,
      rawPaiements,
      rawNotes,
      nextChefs,
      nextClasses
    );
    liveDataRef.current = { inscriptions: nextInscriptions, paiements: nextPaiements };
    setInscriptions(nextInscriptions);
    setPaiements(nextPaiements);
    if (nextDortoirs) setDortoirs(nextDortoirs);
    setClasses(nextClasses);
    setChefsQuartier(nextChefs);
    setNotesExamens(nextNotes);
    if (nextConfig) setConfigCapaciteClasses(nextConfig);
    if (nextSeuils) setConfigSeuilsNiveaux(nextSeuils);
    setStats(buildStats(nextInscriptions, nextPaiements));
  }, []);

  const loadAll = useCallback(async function load(silent = false, forceNetwork = false) {
    if (!forceNetwork && !silent) {
      const cached = readDataCache();
      if (cached?.inscriptions) {
        applyHydratedState(
          cached.inscriptions,
          cached.paiements || [],
          cached.notes || [],
          cached.chefs || [],
          cached.classes || [],
          cached.dortoirs || [],
          cached.config || [],
          cached.seuils || []
        );
        setLastUpdate(new Date(cached.savedAt));
        setLoading(false);
        setError(null);
        return;
      }
    }

    if (isLoadingRef.current) {
      reloadQueuedRef.current = true;
      return;
    }
    isLoadingRef.current = true;

    if (!silent) setLoading(true);

    const startTime = Date.now();
    try {
      const [
        inscriptionsRes,
        paiementsRes,
        dortoirsRes,
        classesRes,
        chefsQuartierRes,
        notesExamensRes,
        configCapaciteRes,
        configSeuilsRes,
      ] = await Promise.all([
        fetchAllInscriptions(),
        supabase
          .from('paiements')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('dortoirs').select('*').order('nom'),
        supabase.from('classes').select('*').order('nom'),
        supabase.from('chefs_quartier').select('*').order('nom_complet'),
        supabase
          .from('notes_examens')
          .select('*'),
        supabase.from('config_capacite_classes').select('*').order('niveau'),
        supabase.from('config_seuils_niveaux').select('*').order('note_max'),
      ]);

      if (!mountedRef.current) return;

      if (inscriptionsRes.error) throw inscriptionsRes.error;
      const rawInscriptions = inscriptionsRes.data || [];
      const rawPaiements = paiementsRes.error ? [] : (paiementsRes.data || []);
      const nextDortoirs = dortoirsRes.error ? [] : (dortoirsRes.data || []);
      const nextClasses = classesRes.error ? [] : (classesRes.data || []);
      const nextChefs = chefsQuartierRes.error ? [] : (chefsQuartierRes.data || []);
      const rawNotes = notesExamensRes.error ? [] : (notesExamensRes.data || []);
      const nextConfig = configCapaciteRes.error ? [] : (configCapaciteRes.data || []);
      const nextSeuils = configSeuilsRes.error ? [] : (configSeuilsRes.data || []);

      applyHydratedState(
        rawInscriptions,
        rawPaiements,
        rawNotes,
        nextChefs,
        nextClasses,
        nextDortoirs,
        nextConfig,
        nextSeuils
      );
      writeDataCache({
        inscriptions: rawInscriptions,
        paiements: rawPaiements,
        notes: rawNotes,
        chefs: nextChefs,
        classes: nextClasses,
        dortoirs: nextDortoirs,
        config: nextConfig,
        seuils: nextSeuils,
      });
      setLastUpdate(new Date());
      setError(null);

      console.log(`DataContext: ✅ Chargé en ${Date.now() - startTime}ms`);
    } catch (err) {
      console.error('DataContext: Erreur:', err?.message || err);
      if (mountedRef.current) setError(err?.message || 'Erreur chargement données');
    } finally {
      if (mountedRef.current) setLoading(false);
      isLoadingRef.current = false;
      if (mountedRef.current && reloadQueuedRef.current) {
        reloadQueuedRef.current = false;
        await load(true, true);
      }
    }
  }, [applyHydratedState]);

  // Applique les événements Realtime directement en mémoire (0 octet d'egress API !)
  const applyRealtimeInscription = useCallback((eventType, row) => {
    if (!row?.id) return;
    const chefById = new Map(refDataRef.current.chefs.map(c => [c.id, c]));
    const hydratedRow = {
      ...row,
      chef_quartier: row.chef_quartier_id ? (chefById.get(row.chef_quartier_id) ?? null) : null,
    };
    const prevInscr = liveDataRef.current.inscriptions;
    let nextInscr;
    if (eventType === 'DELETE') {
      nextInscr = prevInscr.filter(i => i?.id !== row.id);
    } else if (prevInscr.some(i => i?.id === row.id)) {
      nextInscr = prevInscr.map(i => (i?.id === row.id ? { ...i, ...hydratedRow } : i));
    } else {
      nextInscr = [hydratedRow, ...prevInscr];
    }
    const inscById = new Map(nextInscr.map(i => [i.id, i]));
    const nextPaiements = liveDataRef.current.paiements.map(p => ({
      ...p,
      inscription: p.inscription_id ? (inscById.get(p.inscription_id) ?? p.inscription ?? null) : null,
    }));
    const classeById = new Map(refDataRef.current.classes.map(c => [c.id, c]));
    const nextNotes = refDataRef.current.notes.map(n => ({
      ...n,
      inscription: n.inscription_id ? (inscById.get(n.inscription_id) ?? null) : null,
      classe: n.classe_id ? (classeById.get(n.classe_id) ?? null) : null,
    }));
    liveDataRef.current = { inscriptions: nextInscr, paiements: nextPaiements };
    setInscriptions(nextInscr);
    setPaiements(nextPaiements);
    setNotesExamens(nextNotes);
    setStats(buildStats(nextInscr, nextPaiements));
    setLastUpdate(new Date());
    clearDataCache();
  }, []);

  const applyRealtimePaiement = useCallback((eventType, row) => {
    if (!row?.id) return;
    const inscById = new Map(liveDataRef.current.inscriptions.map(i => [i.id, i]));
    const hydratedRow = {
      ...row,
      inscription: row.inscription_id ? (inscById.get(row.inscription_id) ?? null) : null,
    };
    const prevPaiem = liveDataRef.current.paiements;
    let nextPaiem;
    if (eventType === 'DELETE') {
      nextPaiem = prevPaiem.filter(p => p?.id !== row.id);
    } else if (prevPaiem.some(p => p?.id === row.id)) {
      nextPaiem = prevPaiem.map(p => (p?.id === row.id ? { ...p, ...hydratedRow } : p));
    } else {
      nextPaiem = [hydratedRow, ...prevPaiem];
    }
    liveDataRef.current = { ...liveDataRef.current, paiements: nextPaiem };
    setPaiements(nextPaiem);
    setStats(buildStats(liveDataRef.current.inscriptions, nextPaiem));
    setLastUpdate(new Date());
    clearDataCache();
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    /* eslint-disable react-hooks/set-state-in-effect -- reset synchrone à la déconnexion */
    if (!isAuthenticated) {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      clearDataCache();
      liveDataRef.current = { inscriptions: [], paiements: [] };
      setInscriptions([]);
      setPaiements([]);
      setDortoirs([]);
      setClasses([]);
      setChefsQuartier([]);
      setNotesExamens([]);
      setConfigCapaciteClasses([]);
      setStats(buildStats([], []));
      setLastUpdate(null);
      setLoading(false);
      setError(null);
      return;
    }
    /* eslint-enable react-hooks/set-state-in-effect */

    console.log('DataContext: 🚀 Utilisateur connecté, chargement...');
    loadAll(false);

    pollingRef.current = setInterval(() => {
      if (mountedRef.current && document.visibilityState === 'visible') {
        loadAll(true, true);
      }
    }, 15 * 60 * 1000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [isAuthenticated, loadAll]);

  useEffect(() => {
    return () => {
      mountedRef.current = false;
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, []);

  const refresh = useCallback(async () => {
    console.log('DataContext: Rafraîchissement manuel');
    clearDataCache();
    await loadAll(false, true);
  }, [loadAll]);

  const statsScientifique = useMemo(() => {
    const safeInscriptions = Array.isArray(inscriptions) ? inscriptions : [];
    const safeNotes = Array.isArray(notesExamens) ? notesExamens : [];
    const safeClasses = Array.isArray(classes) ? classes : [];

    // Pour la cellule scientifique, ne compter que les inscriptions qui sont visibles
    // c'est-à-dire : 
    // - Les inscriptions NON président validées (ancien système)
    // - Les inscriptions président avec workflow_status = 'completed'
    const inscriptionsVisiblesScientifique = safeInscriptions.filter(i => {
      // Pépinière : exclu de la cellule scientifique
      if (isExcluScientifique(i)) return false;
      // Si inscription président, elle doit être completed
      if (i?.created_by === 'president') {
        return i?.workflow_status === 'completed' && i?.statut === 'valide';
      }
      // Sinon, seules les inscriptions validées sont comptées
      return i?.statut === 'valide';
    });

    const totalParticipantsValides = inscriptionsVisiblesScientifique.length;

    const parNiveauSets = {
      niveau_1: new Set(),
      niveau_2: new Set(),
      niveau_3: new Set(),
      niveau_superieur: new Set(),
    };

    const inscriptionIdsAvecNoteEntree = new Set();
    const inscriptionIdsAvecMoyenne = new Set();
    const inscById = new Map(safeInscriptions.map(i => [i?.id, i]));

    for (const note of safeNotes) {
      const inscriptionId = note?.inscription_id;
      if (!inscriptionId) continue;
      // Pépinière : notes ignorées dans les stats scientifiques
      if (isExcluScientifique(note?.inscription ?? inscById.get(inscriptionId))) continue;

      const niveau = note?.niveau_attribue;
      if (niveau && Object.prototype.hasOwnProperty.call(parNiveauSets, niveau)) {
        parNiveauSets[niveau].add(inscriptionId);
      }

      const noteEntree = note?.note_entree;
      if (noteEntree !== null && noteEntree !== undefined && noteEntree !== '') {
        inscriptionIdsAvecNoteEntree.add(inscriptionId);
      }

      const moyenne = note?.moyenne;
      if (moyenne !== null && moyenne !== undefined && moyenne !== '') {
        inscriptionIdsAvecMoyenne.add(inscriptionId);
      }
    }

    return {
      totalParticipantsValides,
      participantsAvecNoteEntree: inscriptionIdsAvecNoteEntree.size,
      participantsAvecMoyenne: inscriptionIdsAvecMoyenne.size,
      totalClasses: safeClasses.length,
      parNiveau: {
        niveau_1: parNiveauSets.niveau_1.size,
        niveau_2: parNiveauSets.niveau_2.size,
        niveau_3: parNiveauSets.niveau_3.size,
        niveau_superieur: parNiveauSets.niveau_superieur.size,
      },
    };
  }, [inscriptions, notesExamens, classes]);

  // Fonctions “locales” utilisées par certaines pages pour mise à jour instantanée UI
  const updateInscriptionLocal = useCallback((id, updates) => {
    clearDataCache();
    setInscriptions(prev => {
      const next = prev.map(i => (i?.id === id ? { ...i, ...updates } : i));
      liveDataRef.current = { ...liveDataRef.current, inscriptions: next };
      return next;
    });
  }, []);

  const deleteInscriptionLocal = useCallback((id) => {
    clearDataCache();
    setInscriptions(prev => {
      const next = prev.filter(i => i?.id !== id);
      liveDataRef.current = { ...liveDataRef.current, inscriptions: next };
      return next;
    });
  }, []);

  const updatePaiementLocal = useCallback((id, updates) => {
    clearDataCache();
    setPaiements(prev => {
      const next = prev.map(p => (p?.id === id ? { ...p, ...updates } : p));
      liveDataRef.current = { ...liveDataRef.current, paiements: next };
      return next;
    });
  }, []);

  const updateNoteLocal = useCallback((id, updates) => {
    clearDataCache();
    setNotesExamens(prev => {
      const next = prev.map(n => (n?.id === id ? { ...n, ...updates } : n));
      refDataRef.current = { ...refDataRef.current, notes: next };
      return next;
    });
  }, []);

  const addInscriptionLocal = useCallback((inscription) => {
    if (!inscription) return;
    clearDataCache();
    setInscriptions(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const exists = base.some(i => i?.id === inscription?.id);
      const next = exists ? base.map(i => (i?.id === inscription?.id ? { ...i, ...inscription } : i)) : [inscription, ...base];
      liveDataRef.current = { ...liveDataRef.current, inscriptions: next };
      return next;
    });
  }, []);

  const addPaiementLocal = useCallback((paiement) => {
    if (!paiement) return;
    clearDataCache();
    setPaiements(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const exists = base.some(p => p?.id === paiement?.id);
      const next = exists ? base.map(p => (p?.id === paiement?.id ? { ...p, ...paiement } : p)) : [paiement, ...base];
      liveDataRef.current = { ...liveDataRef.current, paiements: next };
      return next;
    });
  }, []);

  // Temps réel caisse & dossiers : applique directement les payloads en mémoire (0 egress réseau).
  useEffect(() => {
    if (!isAuthenticated) return;
    const channel = supabase
      .channel("caisse-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: SUPABASE_SCHEMA, table: "paiements" },
        (payload) => {
          const row = payload?.new;
          if (row) applyRealtimePaiement("INSERT", row);
          if (row?.statut === "attente") {
            setCaisseEvent({ versement: row, at: Date.now() });
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: SUPABASE_SCHEMA, table: "paiements" },
        (payload) => {
          if (payload?.new?.id) applyRealtimePaiement("UPDATE", payload.new);
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: SUPABASE_SCHEMA, table: "inscriptions" },
        (payload) => {
          if (payload?.new?.id) applyRealtimeInscription("INSERT", payload.new);
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: SUPABASE_SCHEMA, table: "inscriptions" },
        (payload) => {
          if (payload?.new?.id) applyRealtimeInscription("UPDATE", payload.new);
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: SUPABASE_SCHEMA, table: "inscriptions" },
        (payload) => {
          if (payload?.old?.id) applyRealtimeInscription("DELETE", payload.old);
        }
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [isAuthenticated, applyRealtimeInscription, applyRealtimePaiement]);

  const addClasseLocal = useCallback((classe) => {
    if (!classe) return;
    clearDataCache();
    setClasses(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const exists = base.some(c => c?.id === classe?.id);
      const next = exists ? base.map(c => (c?.id === classe?.id ? { ...c, ...classe } : c)) : [...base, classe];
      refDataRef.current = { ...refDataRef.current, classes: next };
      return next;
    });
  }, []);

  const addNoteLocal = useCallback((note) => {
    if (!note) return;
    clearDataCache();
    setNotesExamens(prev => {
      const base = Array.isArray(prev) ? prev : [];
      const exists = base.some(n => n?.id === note?.id);
      const next = exists ? base.map(n => (n?.id === note?.id ? { ...n, ...note } : n)) : [...base, note];
      refDataRef.current = { ...refDataRef.current, notes: next };
      return next;
    });
  }, []);

  const value = {
    inscriptions,
    paiements,
    dortoirs,
    classes,
    chefsQuartier,
    notesExamens,
    configCapaciteClasses,
    configSeuilsNiveaux,
    stats,
    statsScientifique,
    lastUpdate,
    caisseEvent,
    loading,
    error,
    refresh,
    addInscriptionLocal,
    addPaiementLocal,
    addClasseLocal,
    addNoteLocal,
    updateInscriptionLocal,
    deleteInscriptionLocal,
    updatePaiementLocal,
    updateNoteLocal,
  };

  return (
    <DataContext.Provider value={value}>
      {children}
    </DataContext.Provider>
  );
}

// useData + DataContext vivent dans ./data-context (fast refresh).
