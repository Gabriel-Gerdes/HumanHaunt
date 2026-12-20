package expo.modules.meshtransport

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import java.util.UUID

interface MeshTransportListener {
    fun onLinkOpened(linkId: String, role: String, maxFrameSize: Int)
    fun onLinkClosed(linkId: String, reason: String)
    fun onFrame(linkId: String, data: ByteArray)
    fun onStateChanged(state: String)
    fun onError(message: String)
}

const val ATT_OVERHEAD = 3
const val DEFAULT_ATT_MTU = 23
val CCCD_UUID: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

/** Shared context handed to the central and peripheral roles. All work runs on [handler]. */
class MeshContext(
    val context: Context,
    val bluetoothManager: BluetoothManager,
    val handler: Handler,
    val listener: MeshTransportListener,
    val serviceUuid: UUID,
    val characteristicUuid: UUID,
)

/**
 * bitchat-style BLE mesh transport: every phone is simultaneously a GATT peripheral (advertising
 * the HumanHaunt service) and a GATT central (scanning for and connecting to peers). It moves
 * opaque frames only; the TypeScript mesh protocol does handshakes, dedup and relay.
 */
@SuppressLint("MissingPermission")
class BleMeshManager(private val context: Context, private val listener: MeshTransportListener) {
    private val thread = HandlerThread("humanhaunt-mesh").apply { start() }
    private val handler = Handler(thread.looper)
    private val bluetoothManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
    private var central: CentralRole? = null
    private var peripheral: PeripheralRole? = null
    private var uuids: Pair<UUID, UUID>? = null

    private val stateReceiver = object : BroadcastReceiver() {
        override fun onReceive(receiverContext: Context, intent: Intent) {
            handler.post {
                val currentState = state()
                listener.onStateChanged(currentState)
                if (currentState == "poweredOn") restartRoles() else stopRoles("bluetooth $currentState")
            }
        }
    }

    init {
        val filter = IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(stateReceiver, filter, Context.RECEIVER_EXPORTED)
        } else {
            context.registerReceiver(stateReceiver, filter)
        }
    }

    fun state(): String {
        if (!context.packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE)) return "unsupported"
        val adapter = bluetoothManager.adapter ?: return "unsupported"
        return try {
            if (adapter.isEnabled) "poweredOn" else "poweredOff"
        } catch (_: SecurityException) {
            "unauthorized"
        }
    }

    fun start(serviceUuid: UUID, characteristicUuid: UUID) {
        handler.post {
            uuids = Pair(serviceUuid, characteristicUuid)
            restartRoles()
        }
    }

    fun stop() {
        handler.post {
            uuids = null
            stopRoles("stopped")
        }
    }

    fun send(linkId: String, frame: ByteArray, completion: (String?) -> Unit) {
        handler.post {
            val write = PendingWrite(frame, completion)
            when {
                linkId.startsWith(CentralRole.PREFIX) -> central?.send(linkId, write)
                linkId.startsWith(PeripheralRole.PREFIX) -> peripheral?.send(linkId, write)
                else -> null
            } ?: completion("unknown link $linkId")
        }
    }

    fun disconnect(linkId: String) {
        handler.post {
            central?.disconnect(linkId)
            peripheral?.disconnect(linkId)
        }
    }

    fun shutdown() {
        handler.post {
            stopRoles("shutdown")
            try {
                context.unregisterReceiver(stateReceiver)
            } catch (_: IllegalArgumentException) {
                // Receiver was never registered or is already gone.
            }
            thread.quitSafely()
        }
    }

    private fun restartRoles() {
        val (serviceUuid, characteristicUuid) = uuids ?: return
        stopRoles("restarting")
        if (state() != "poweredOn") {
            listener.onStateChanged(state())
            return
        }
        val mesh = MeshContext(context, bluetoothManager, handler, listener, serviceUuid, characteristicUuid)
        try {
            peripheral = PeripheralRole(mesh).also { it.start() }
            central = CentralRole(mesh).also { it.start() }
        } catch (error: SecurityException) {
            listener.onStateChanged("unauthorized")
            listener.onError("Bluetooth permission missing: ${error.message}")
        }
    }

    private fun stopRoles(reason: String) {
        central?.stop(reason)
        peripheral?.stop(reason)
        central = null
        peripheral = null
    }
}
