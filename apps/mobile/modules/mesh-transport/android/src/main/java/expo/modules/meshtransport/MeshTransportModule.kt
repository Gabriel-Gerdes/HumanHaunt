package expo.modules.meshtransport

import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class MeshTransportException(message: String) : CodedException("ERR_MESH_TRANSPORT", message, null)

/** JS bridge for [BleMeshManager]. Frames cross the bridge as base64 strings. */
class MeshTransportModule : Module() {
    private var manager: BleMeshManager? = null

    private val listener = object : MeshTransportListener {
        override fun onLinkOpened(linkId: String, role: String, maxFrameSize: Int) {
            sendEvent("onLinkOpened", mapOf("linkId" to linkId, "role" to role, "maxFrameSize" to maxFrameSize))
        }

        override fun onLinkClosed(linkId: String, reason: String) {
            sendEvent("onLinkClosed", mapOf("linkId" to linkId, "reason" to reason))
        }

        override fun onFrame(linkId: String, data: ByteArray) {
            sendEvent("onFrame", mapOf("linkId" to linkId, "data" to Base64.encodeToString(data, Base64.NO_WRAP)))
        }

        override fun onStateChanged(state: String) {
            sendEvent("onStateChanged", mapOf("state" to state))
        }

        override fun onError(message: String) {
            sendEvent("onError", mapOf("message" to message))
        }
    }

    private fun requireManager(): BleMeshManager {
        manager?.let { return it }
        val context = appContext.reactContext ?: throw MeshTransportException("React context unavailable")
        return BleMeshManager(context.applicationContext, listener).also { manager = it }
    }

    override fun definition() = ModuleDefinition {
        Name("MeshTransport")

        Events("onLinkOpened", "onLinkClosed", "onFrame", "onStateChanged", "onError")

        AsyncFunction("startAsync") { options: Map<String, String> ->
            val service = options["serviceUuid"] ?: throw MeshTransportException("serviceUuid is required")
            val characteristic =
                options["characteristicUuid"] ?: throw MeshTransportException("characteristicUuid is required")
            requireManager().start(UUID.fromString(service), UUID.fromString(characteristic))
        }

        AsyncFunction("stopAsync") {
            manager?.stop()
        }

        AsyncFunction("sendAsync") { linkId: String, base64Frame: String, promise: Promise ->
            val frame = Base64.decode(base64Frame, Base64.NO_WRAP)
            requireManager().send(linkId, frame) { error ->
                if (error == null) promise.resolve(null) else promise.reject(MeshTransportException(error))
            }
        }

        AsyncFunction("disconnectAsync") { linkId: String ->
            manager?.disconnect(linkId)
        }

        AsyncFunction("getStateAsync") {
            requireManager().state()
        }

        OnDestroy {
            manager?.shutdown()
            manager = null
        }
    }
}
