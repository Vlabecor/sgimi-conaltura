import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAEkurO2AxKr90cPmZR2Kg2HrdEOHinWg0",
  authDomain: "sgimidemo.firebaseapp.com",
  projectId: "sgimidemo",
  storageBucket: "sgimidemo.firebasestorage.app",
  messagingSenderId: "1083432770414",
  appId: "1:1083432770414:web:148e855ac88e804972ff7f",
  measurementId: "G-MLHMK9LXXN"
};

const app = initializeApp(firebaseConfig, "sgimi-demo");

export const authDemo = getAuth(app);
export const dbDemo = getFirestore(app);
