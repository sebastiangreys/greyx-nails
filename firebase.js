
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCNwbOEm3mSgogbnBFl3kRoP_lYp6-UqWg",
  authDomain: "greyx-nails.firebaseapp.com",
  projectId: "greyx-nails",
  storageBucket: "greyx-nails.firebasestorage.app",
  messagingSenderId: "477777496184",
  appId: "1:477777496184:web:694e46e6feac206140858d",
  measurementId: "G-PD7CJHXLWD"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
