import { create } from "zustand";
import { persist } from "zustand/middleware";

export type UserRole = "student" | "teacher";

interface User {
  id: string;
  name: string;
  role: UserRole;
}

interface AuthState {
  user: User | null;
  isLoggedIn: boolean;
  login: (role: UserRole) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isLoggedIn: false,

      login: (role: UserRole) => {
        const user: User = {
          id: role === "student" ? "student-demo" : "teacher-demo",
          name: role === "student" ? "张同学" : "王老师",
          role,
        };
        set({ user, isLoggedIn: true });
      },

      logout: () => {
        set({ user: null, isLoggedIn: false });
      },
    }),
    { name: "js-master-auth" }
  )
);
