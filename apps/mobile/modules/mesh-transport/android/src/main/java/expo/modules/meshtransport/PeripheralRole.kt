package expo.modules.meshtransport

import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.os.Build
import android.os.ParcelUuid

/** Hosts the mesh GATT service and advertises it so other phones can connect to us. */
@SuppressLint("MissingPermission")
class PeripheralRole(private val mesh: MeshContext) {
    companion object {
        const val PREFIX = "p:"
    }

    private class Link(val device: BluetoothDevice) {
        var mtu = DEFAULT_ATT_MTU
        var isOpen = false
        val queue = LinkQueue()
    }

    private val links = HashMap<String, Link>()
    private var server: BluetoothGattServer? = null
    private var characteristic: BluetoothGattCharacteristic? = null
    private val advertiser get() = mesh.bluetoothManager.adapter?.bluetoothLeAdvertiser

    private val advertiseCallback = object : AdvertiseCallback() {
        override fun onStartFailure(errorCode: Int) {
            mesh.handler.post { mesh.listener.onError("BLE advertising failed with code $errorCode") }
        }
    }

    fun start() {
        val gattServer = mesh.bluetoothManager.openGattServer(mesh.context, serverCallback) ?: run {
            mesh.listener.onError("Could not open GATT server")
            return
        }
        val meshCharacteristic = BluetoothGattCharacteristic(
            mesh.characteristicUuid,
            BluetoothGattCharacteristic.PROPERTY_WRITE or
                BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE or
                BluetoothGattCharacteristic.PROPERTY_NOTIFY,
            BluetoothGattCharacteristic.PERMISSION_WRITE,
        )
        meshCharacteristic.addDescriptor(
            BluetoothGattDescriptor(
                CCCD_UUID,
                BluetoothGattDescriptor.PERMISSION_READ or BluetoothGattDescriptor.PERMISSION_WRITE,
            ),
        )
        val service = BluetoothGattService(mesh.serviceUuid, BluetoothGattService.SERVICE_TYPE_PRIMARY)
        service.addCharacteristic(meshCharacteristic)
        server = gattServer
        characteristic = meshCharacteristic
        gattServer.addService(service)
    }

    fun stop(reason: String) {
        try {
            advertiser?.stopAdvertising(advertiseCallback)
        } catch (_: IllegalStateException) {
            // Adapter already off.
        }
        for (linkId in links.keys.toList()) close(linkId, reason)
        server?.close()
        server = null
    }

    fun send(linkId: String, write: PendingWrite): Unit? {
        val link = links[linkId]?.takeIf { it.isOpen } ?: return null
        link.queue.enqueue(write)
        pump(link)
        return Unit
    }

    fun disconnect(linkId: String) {
        val link = links[linkId] ?: return
        server?.cancelConnection(link.device)
        close(linkId, "disconnected by app")
    }

    private fun startAdvertising() {
        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM)
            .setConnectable(true)
            .build()
        val data = AdvertiseData.Builder()
            .addServiceUuid(ParcelUuid(mesh.serviceUuid))
            .setIncludeDeviceName(false)
            .build()
        advertiser?.startAdvertising(settings, data, advertiseCallback)
    }

    private fun close(linkId: String, reason: String) {
        val link = links.remove(linkId) ?: return
        link.queue.failAll("link closed: $reason")
        if (link.isOpen) mesh.listener.onLinkClosed(linkId, reason)
    }

    private fun pump(link: Link) {
        val gattServer = server ?: return
        val meshCharacteristic = characteristic ?: return
        val write = link.queue.next() ?: return
        val isAccepted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            gattServer.notifyCharacteristicChanged(link.device, meshCharacteristic, false, write.data) ==
                BluetoothStatusCodes.SUCCESS
        } else {
            @Suppress("DEPRECATION")
            meshCharacteristic.value = write.data
            @Suppress("DEPRECATION")
            gattServer.notifyCharacteristicChanged(link.device, meshCharacteristic, false)
        }
        if (!isAccepted) {
            link.queue.complete("notification rejected by the Bluetooth stack")
            pump(link)
        }
    }

    private fun respond(device: BluetoothDevice, requestId: Int, status: Int) {
        server?.sendResponse(device, requestId, status, 0, null)
    }

    private val serverCallback = object : BluetoothGattServerCallback() {
        override fun onServiceAdded(status: Int, service: BluetoothGattService) {
            mesh.handler.post {
                if (status == BluetoothGatt.GATT_SUCCESS) startAdvertising()
                else mesh.listener.onError("Could not add GATT service (status $status)")
            }
        }

        override fun onConnectionStateChange(device: BluetoothDevice, status: Int, newState: Int) {
            mesh.handler.post {
                val linkId = PREFIX + device.address
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    links.getOrPut(linkId) { Link(device) }
                } else {
                    close(linkId, "connection lost (status $status)")
                }
            }
        }

        override fun onMtuChanged(device: BluetoothDevice, mtu: Int) {
            mesh.handler.post { links[PREFIX + device.address]?.mtu = mtu }
        }

        override fun onDescriptorWriteRequest(
            device: BluetoothDevice,
            requestId: Int,
            descriptor: BluetoothGattDescriptor,
            preparedWrite: Boolean,
            responseNeeded: Boolean,
            offset: Int,
            value: ByteArray,
        ) {
            if (responseNeeded) respond(device, requestId, BluetoothGatt.GATT_SUCCESS)
            mesh.handler.post {
                val linkId = PREFIX + device.address
                val link = links.getOrPut(linkId) { Link(device) }
                val isSubscribed = descriptor.uuid == CCCD_UUID &&
                    value.contentEquals(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE)
                if (isSubscribed && !link.isOpen) {
                    link.isOpen = true
                    mesh.listener.onLinkOpened(linkId, "peripheral", link.mtu - ATT_OVERHEAD)
                } else if (!isSubscribed && link.isOpen) {
                    close(linkId, "peer unsubscribed")
                }
            }
        }

        override fun onCharacteristicWriteRequest(
            device: BluetoothDevice,
            requestId: Int,
            characteristic: BluetoothGattCharacteristic,
            preparedWrite: Boolean,
            responseNeeded: Boolean,
            offset: Int,
            value: ByteArray,
        ) {
            val isValid = !preparedWrite && offset == 0 && characteristic.uuid == mesh.characteristicUuid
            if (responseNeeded) {
                respond(device, requestId, if (isValid) BluetoothGatt.GATT_SUCCESS else BluetoothGatt.GATT_FAILURE)
            }
            if (!isValid) return
            val copy = value.copyOf()
            mesh.handler.post {
                val linkId = PREFIX + device.address
                if (links[linkId]?.isOpen == true) mesh.listener.onFrame(linkId, copy)
            }
        }

        override fun onNotificationSent(device: BluetoothDevice, status: Int) {
            mesh.handler.post {
                val link = links[PREFIX + device.address] ?: return@post
                link.queue.complete(if (status == BluetoothGatt.GATT_SUCCESS) null else "notify failed ($status)")
                pump(link)
            }
        }
    }
}
