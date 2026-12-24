import { createContext, useContext } from 'react';
import type { BankOperation, BankState } from './types';
import type {PaymentRequest} from '../receiz/payment-request';
import type { Panel } from '../components/BottomNav';
export type UIAction = {kind:'market-trade';marketItemId:string;side:'buy'|'sell'} | {kind:'messages';business?:true;twin?:true} | {kind:'profile';vaults?:'create';creators?:true;invite?:string} | {kind:'balance';focus?:'settlement'} | { kind: 'receive'; nearbyPayment?: string } | { kind: 'store'; ownerUid: string } | { kind: 'currencies' | 'neurons' | 'earn-originals' | 'account-proof' | 'deposit' | 'growth' | 'currency' | 'exchange' | 'rules' | 'business' } | { kind: 'send'; nearbyGuide?:{amount?:string}; paymentRequest?:PaymentRequest; assetId?: string; recipient?: {userId:string;username:string} } | { kind: 'asset' | 'proof' | 'bridge'; assetId: string } | { kind: 'trade'; assetId: string; mode: 'buy' | 'sell' } | { kind: 'pending'; depositId: string };
export interface BankContextValue { state: BankState; commit: (operation: BankOperation) => void; open: (action: UIAction) => void; close: () => void; navigate: (panel: Panel) => void; updateIdentity: (publicName: boolean, username: string) => void; saveRule: (title: string, percentage: number, destination: string) => void; resetDemo: () => void; }
export const BankContext = createContext<BankContextValue | null>(null);
export function useBank(): BankContextValue { const context = useContext(BankContext); if (!context) throw new Error('Bank context is required.'); return context; }
