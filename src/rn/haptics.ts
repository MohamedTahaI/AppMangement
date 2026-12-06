/**
 * expo-haptics replacement. Desktop computers have no haptic actuator, so
 * every call is a no-op. TODO: if a future build targets a device with
 * haptic feedback (e.g. a touch-screen kiosk PC), wire this up to that API.
 */
export enum ImpactFeedbackStyle {
  Light = 'light',
  Medium = 'medium',
  Heavy = 'heavy',
}

export enum NotificationFeedbackType {
  Success = 'success',
  Warning = 'warning',
  Error = 'error',
}

export async function impactAsync(_style?: ImpactFeedbackStyle): Promise<void> {}
export async function notificationAsync(_type?: NotificationFeedbackType): Promise<void> {}
export async function selectionAsync(): Promise<void> {}
