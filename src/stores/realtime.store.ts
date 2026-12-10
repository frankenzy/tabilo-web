import { create } from 'zustand';

export type RealtimeStatus = 'connecting' | 'live' | 'offline';

export const useRealtimeStore = create<{ status: RealtimeStatus; set: (status: RealtimeStatus) => void }>((set) => ({
  status: 'connecting',
  set: (status) => set({ status }),
}));
