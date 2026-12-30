"use client";

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User
} from "firebase/auth";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { auth } from "@/lib/firebase/client";
import { createUserBootstrapDocuments } from "@/lib/firebase/user-documents";
import { createWelcomeNotification } from "@/lib/notifications/notifications";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, legalConsentAccepted: boolean) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

type AuthProviderProps = {
  children: ReactNode;
};

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async login(email, password) {
        const credential = await signInWithEmailAndPassword(auth, email, password);
        // Bootstrap idempotente: crea lo spazio Beauty&Souls anche per
        // account Auth preesistenti, senza sovrascrivere dati esistenti.
        await createUserBootstrapDocuments(credential.user);
      },
      async register(email, password, legalConsentAccepted) {
        if (!legalConsentAccepted) {
          throw new Error("Per registrarti devi accettare privacy e termini.");
        }
        const credential = await createUserWithEmailAndPassword(auth, email, password);
        await createUserBootstrapDocuments(credential.user, {
          legalConsentAcceptedAt: new Date().toISOString()
        });
        createWelcomeNotification(credential.user.uid).catch((error) => {
          console.error("Welcome notification failed", error);
        });
      },
      async resetPassword(email) {
        await sendPasswordResetEmail(auth, email);
      },
      async logout() {
        await signOut(auth);
      }
    }),
    [loading, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth deve essere usato dentro AuthProvider.");
  }

  return context;
}
