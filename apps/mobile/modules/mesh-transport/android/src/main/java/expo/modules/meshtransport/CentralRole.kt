package expo.modules.meshtransport

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.os.Build
import android.os.ParcelUuid
import android.os.SystemClock

/** Scans for peers advertising the service and connects to them as a GATT client. */
@SuppressLint("MissingPermission")
class CentralRole(private val mesh: MeshContext) {
    companion object {
        const val PREFIX = "c:"
        private const val MAX_LINKS = 6
        private const val DESIRED_MTU = 517
        /** After JS drops a link (usually a duplicate), leave that address alone for a while. */
        private const val BLOCK_AFTER_DROP_MS = 5 * 60_000L
    }

    private class Link(val gatt: BluetoothGatt) {
        var mtu = DEFAULT_ATT_MTU
        var characteristic: BluetoothGattCharacteristic? = null
        var isOpen = false
        val queue = LinkQueue()
    }

    private val links = HashMap<String, Link>()
    private val connecting = HashSet<String>()
    private val blockedUntil = HashMap<String, Long>()
    private val scanner get() = mesh.bluetoothManager.adapter?.bluetoothLeScanner

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            mesh.handler.post { maybeConnect(result.device) }
        }

        override fun onScanFailed(errorCode: Int) {
            mesh.handler.post { mesh.listener.onError("BLE scan failed with code $errorCode") }
        }
    }

    fun start() {
        val filter = ScanFilter.Builder().setServiceUuid(ParcelUuid(mesh.serviceUuid)).build()
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build()
        scanner?.startScan(listOf(filter), settings, scanCallback)
    }

    fun stop(reason: String) {
        try {
            scanner?.stopScan(scanCallback)
        } catch (_: IllegalStateException) {
            // Adapter already off.
        }
        for (linkId in links.keys.toList()) close(linkId, reason)
        connecting.clear()
    }

    fun send(linkId: String, write: PendingWrite): Unit? {
        val link = links[linkId]?.takeIf { it.isOpen } ?: return null
        link.queue.enqueue(write)
        pump(link)
        return Unit
    }

    fun disconnect(linkId: String) {
        val address = linkId.removePrefix(PREFIX)
        if (links.containsKey(linkId)) {
            blockedUntil[address] = SystemClock.elapsedRealtime() + BLOCK_AFTER_DROP_MS
            close(linkId, "disconnected by app")
        }
    }

    private fun maybeConnect(device: BluetoothDevice) {
        val address = device.address
        val linkId = PREFIX + address
        val isBlocked = (blockedUntil[address] ?: 0L) > SystemClock.elapsedRealtime()
        if (isBlocked || links.containsKey(linkId) || address in connecting) return
        if (links.size + connecting.size >= MAX_LINKS) return
        connecting.add(address)
        device.connectGatt(mesh.context, false, gattCallback, BluetoothDevice.TRANSPORT_LE)
    }

    private fun close(linkId: String, reason: String) {
        val link = links.remove(linkId) ?: return
        link.queue.failAll("link closed: $reason")
        link.gatt.disconnect()
        link.gatt.close()
        if (link.isOpen) mesh.listener.onLinkClosed(linkId, reason)
    }

    private fun pump(link: Link) {
        val characteristic = link.characteristic ?: return
        val write = link.queue.next() ?: return
        val isAccepted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            link.gatt.writeCharacteristic(
                characteristic,
                write.data,
                BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT,
            ) == BluetoothStatusCodes.SUCCESS
        } else {
            @Suppress("DEPRECATION")
            characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
            @Suppress("DEPRECATION")
            characteristic.value = write.data
            @Suppress("DEPRECATION")
            link.gatt.writeCharacteristic(characteristic)
        }
        if (!isAccepted) {
            link.queue.complete("write rejected by the Bluetooth stack")
            pump(link)
        }
    }

    private fun enableNotifications(link: Link, characteristic: BluetoothGattCharacteristic) {
        link.gatt.setCharacteristicNotification(characteristic, true)
        val descriptor = characteristic.getDescriptor(CCCD_UUID) ?: return
        val value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            link.gatt.writeDescriptor(descriptor, value)
        } else {
            @Suppress("DEPRECATION")
            descriptor.value = value
            @Suppress("DEPRECATION")
            link.gatt.writeDescriptor(descriptor)
        }
    }

    private val gattCallback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
            mesh.handler.post {
                val address = gatt.device.address
                val linkId = PREFIX + address
                connecting.remove(address)
                if (status == BluetoothGatt.GATT_SUCCESS && newState == BluetoothProfile.STATE_CONNECTED) {
                    links[linkId] = Link(gatt)
                    gatt.requestMtu(DESIRED_MTU)
                } else if (links.containsKey(linkId)) {
                    close(linkId, "connection lost (status $status)")
                } else {
                    gatt.close()
                }
            }
        }

        override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) {
            mesh.handler.post {
                val link = links[PREFIX + gatt.device.address] ?: return@post
                if (status == BluetoothGatt.GATT_SUCCESS) link.mtu = mtu
                gatt.discoverServices()
            }
        }

        override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
            mesh.handler.post {
                val linkId = PREFIX + gatt.device.address
                val link = links[linkId] ?: return@post
                val characteristic = gatt.getService(mesh.serviceUuid)?.getCharacteristic(mesh.characteristicUuid)
                if (characteristic == null) {
                    close(linkId, "peer does not expose the mesh characteristic")
                    return@post
                }
                link.characteristic = characteristic
                enableNotifications(link, characteristic)
            }
        }

        override fun onDescriptorWrite(gatt: BluetoothGatt, descriptor: BluetoothGattDescriptor, status: Int) {
            mesh.handler.post {
                val linkId = PREFIX + gatt.device.address
                val link = links[linkId] ?: return@post
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    close(linkId, "could not subscribe (status $status)")
                    return@post
                }
                link.isOpen = true
                mesh.listener.onLinkOpened(linkId, "central", link.mtu - ATT_OVERHEAD)
            }
        }

        override fun onCharacteristicWrite(
            gatt: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            status: Int,
        ) {
            mesh.handler.post {
                val link = links[PREFIX + gatt.device.address] ?: return@post
                link.queue.complete(if (status == BluetoothGatt.GATT_SUCCESS) null else "write failed ($status)")
                pump(link)
            }
        }

        override fun onCharacteristicChanged(
            gatt: BluetoothGatt,
            characteristic: BluetoothGattCharacteristic,
            value: ByteArray,
        ) {
            val copy = value.copyOf()
            mesh.handler.post { mesh.listener.onFrame(PREFIX + gatt.device.address, copy) }
        }

        @Deprecated("Called instead of the ByteArray overload before Android 13")
        override fun onCharacteristicChanged(gatt: BluetoothGatt, characteristic: BluetoothGattCharacteristic) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return
            @Suppress("DEPRECATION")
            val copy = characteristic.value?.copyOf() ?: return
            mesh.handler.post { mesh.listener.onFrame(PREFIX + gatt.device.address, copy) }
        }
    }
}
