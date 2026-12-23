import { createContext, type ReactNode } from 'react';

/** The phone account menu, drawn by the auth layer and shown in the store header beside the basket. */
export const HeaderAccountSlot = createContext<ReactNode>(null);
