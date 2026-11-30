export const DEVICE_OPTIONS = [
  { id: 'keyboard', label: 'A keyboard' },
  { id: 'mouse', label: 'A mouse (not a trackpad)' },
  { id: 'trackpad', label: 'A trackpad' },
  { id: 'touch_screen', label: 'A touch screen' },
  { id: 'stylus', label: 'A stylus' }
] as const;

export type DeviceOptionId = (typeof DEVICE_OPTIONS)[number]['id'];
