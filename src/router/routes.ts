/**
 * Centralized route paths (mirrors the mobile app's expo-router file
 * layout, minus the "(tabs)" grouping segment which react-router has no
 * equivalent for).
 */
export const routes = {
  home: '/',
  collection: '/collection',
  expenses: '/expenses',
  apartments: '/apartments',
  fee: '/fee',
  building: '/building',
  expenseCategories: '/expense-categories',
  adjustments: '/adjustments',
  payment: '/payment',
  specials: '/specials',
  specialDetails: (id: number | string) => `/special-details/${id}`,
  overdue: '/overdue',
  export: '/export',
  backup: '/backup',
  sync: '/sync',
  appPin: '/app-pin',
  chooseApartment: '/choose-apartment',
  apartmentAccount: (id: number | string) => `/apartment-account/${id}`,
  monthStatement: '/month-statement',
  ledger: '/ledger',
  ledgerHistory: '/ledger-history',
} as const;
