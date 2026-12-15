"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type Favourites = { ids: string[]; toggle: (id: string) => void };

export const useFavourites = create<Favourites>()(persist(set => ({
  ids: [],
  toggle: id => set(state => ({
    ids: state.ids.includes(id) ? state.ids.filter(item => item !== id) : [...state.ids, id],
  })),
}), { name: "kickoff-favourites", skipHydration: true }));
