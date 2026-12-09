export * from '../../../shared/types';

export type AppView = 'explore' | 'report' | 'matches' | 'verification';

export interface ActiveUser {
  uid: string;
  name: string;
  email: string;
  idToken: string;
}
