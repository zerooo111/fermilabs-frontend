/**
 * Wallet entity
 * Exports wallet-related functionality
 */
export { WalletContextProvider } from './WalletProvider';
export {
  useWallet,
  useWalletWithErrorHandling,
  useWalletLogin,
  useActiveWalletInfo,
  useAccountIdentity,
  WalletModel,
} from './model';
export {
  authProvider,
  embeddedWalletsEnabled,
  privyIdentityToken,
  type AccountIdentity,
  type LoginMethod,
} from './auth';
export { solscanAccountUrl } from './cluster';
export { WalletList } from './ui/WalletList';
export { WalletPickerHeader, WalletPickerFootnote } from './ui/WalletPickerDialog';
