import { PermissionsAndroid, Platform } from 'react-native';

import type { Permission } from 'react-native';

const ANDROID_12_API_LEVEL = 31;

function requiredAndroidPermissions(): Permission[] {
  if (Number(Platform.Version) >= ANDROID_12_API_LEVEL) {
    return [
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      PermissionsAndroid.PERMISSIONS.BLUETOOTH_ADVERTISE,
    ];
  }
  return [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
}

/**
 * Requests the runtime permissions BLE needs and reports whether all were granted. iOS prompts on
 * first Bluetooth use instead.
 */
export async function canUseBluetooth(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const results = await PermissionsAndroid.requestMultiple(requiredAndroidPermissions());
  return Object.values(results).every((result) => result === PermissionsAndroid.RESULTS.GRANTED);
}
