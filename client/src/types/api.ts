export * from '../../../shared/types';

export type AppView = 'explore' | 'report' | 'matches' | 'verification';

export interface DemoAccount {
  uid: string;
  name: string;
  email: string;
  roleLabel: string;
}

export interface ActiveUser {
  uid: string;
  name: string;
  email: string;
  authMode: 'firebase' | 'demo';
  idToken?: string;
}
