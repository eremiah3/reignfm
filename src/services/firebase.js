const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const firebaseReady = Boolean(config.apiKey && config.projectId && config.appId);

async function firebaseKit() {
  if (!firebaseReady) throw new Error('NOT_CONFIGURED');
  const [appModule, firestore, authModule] = await Promise.all([
    import('firebase/app'),
    import('firebase/firestore'),
    import('firebase/auth'),
  ]);
  const app = appModule.getApps().find((item) => item.name === '[DEFAULT]') || appModule.initializeApp(config);
  return {
    app,
    db: firestore.getFirestore(app),
    auth: authModule.getAuth(app),
    firestore,
    authModule,
  };
}

// Form submissions load Firebase on demand; schedule and auth features load it when configured.
// Every submission starts as status "new" so nothing is published until you review it.
export async function submitForm(name, data) {
  const { db, firestore } = await firebaseKit();
  const { addDoc, collection, serverTimestamp } = firestore;
  await addDoc(collection(db, name), { ...data, status: 'new', createdAt: serverTimestamp() });
}

export async function watchRadioSchedule(onChange, onError) {
  if (!firebaseReady) {
    onChange(null);
    return () => {};
  }
  const { db, firestore } = await firebaseKit();
  return firestore.onSnapshot(
    firestore.doc(db, 'radioSchedule', 'weekly'),
    (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null),
    onError
  );
}

export async function readRadioSchedule() {
  if (!firebaseReady) return null;
  const { db, firestore } = await firebaseKit();
  const snapshot = await firestore.getDoc(firestore.doc(db, 'radioSchedule', 'weekly'));
  return snapshot.exists() ? snapshot.data() : null;
}

export async function writeRadioSchedule(schedule) {
  const { db, firestore } = await firebaseKit();
  await firestore.setDoc(firestore.doc(db, 'radioSchedule', 'weekly'), schedule);
}

export async function watchAuth(onChange, onError) {
  const { auth, authModule } = await firebaseKit();
  return authModule.onAuthStateChanged(auth, onChange, onError);
}

export async function signIn(email, password) {
  const { auth, authModule } = await firebaseKit();
  const credential = await authModule.signInWithEmailAndPassword(auth, email, password);
  return credential.user;
}

export async function signOut() {
  const { auth, authModule } = await firebaseKit();
  await authModule.signOut(auth);
}

export async function isScheduleAdmin(user) {
  if (!user || !firebaseReady) return false;
  const { db, firestore } = await firebaseKit();
  const snapshot = await firestore.getDoc(firestore.doc(db, 'admins', user.uid));
  return snapshot.exists() && snapshot.data().enabled === true;
}

export async function watchRegionalCatalog(onChange, onError) {
  if (!firebaseReady) {
    onChange({ collections: [], stations: [] });
    return () => {};
  }

  const { db, firestore } = await firebaseKit();
  let collections = [];
  let stations = [];
  const publish = () => onChange({ collections, stations });
  const stopCollections = firestore.onSnapshot(
    firestore.collection(db, 'regionalCollections'),
    (snapshot) => {
      collections = snapshot.docs.map((document) => ({ id: document.id, ...document.data() }));
      publish();
    },
    onError
  );
  const stopStations = firestore.onSnapshot(
    firestore.query(
      firestore.collection(db, 'radioStations'),
      firestore.where('verified', '==', true),
      firestore.where('enabled', '==', true)
    ),
    (snapshot) => {
      stations = snapshot.docs.map((document) => ({ id: document.id, ...document.data() }));
      publish();
    },
    onError
  );
  return () => {
    stopCollections();
    stopStations();
  };
}

export async function readAdminRegionalCatalog() {
  const { db, firestore } = await firebaseKit();
  const [collectionsSnapshot, stationsSnapshot] = await Promise.all([
    firestore.getDocs(firestore.collection(db, 'regionalCollections')),
    firestore.getDocs(firestore.collection(db, 'radioStations')),
  ]);
  return {
    collections: collectionsSnapshot.docs.map((document) => ({ id: document.id, ...document.data() })),
    stations: stationsSnapshot.docs.map((document) => ({ id: document.id, ...document.data() })),
  };
}

export async function writeRegionalCollection(id, collectionData) {
  const { db, firestore } = await firebaseKit();
  await firestore.setDoc(
    firestore.doc(db, 'regionalCollections', id),
    { ...collectionData, updatedAt: firestore.serverTimestamp() }
  );
}

export async function writeRadioStation(id, stationData) {
  const { db, firestore } = await firebaseKit();
  await firestore.setDoc(
    firestore.doc(db, 'radioStations', id),
    { ...stationData, updatedAt: firestore.serverTimestamp() }
  );
}
