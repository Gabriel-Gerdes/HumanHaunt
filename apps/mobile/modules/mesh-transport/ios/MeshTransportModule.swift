import CoreBluetooth
import ExpoModulesCore

struct StartOptions: Record {
    @Field var serviceUuid: String = ""
    @Field var characteristicUuid: String = ""
}

final class MeshTransportException: GenericException<String> {
    override var reason: String { param }
}

/// JS bridge for `BleMeshManager`. Frames cross the bridge as base64 strings.
public final class MeshTransportModule: Module, MeshTransportListener {
    private lazy var manager = BleMeshManager(listener: self)

    public func definition() -> ModuleDefinition {
        Name("MeshTransport")

        Events("onLinkOpened", "onLinkClosed", "onFrame", "onStateChanged", "onError")

        AsyncFunction("startAsync") { (options: StartOptions) in
            guard
                let service = UUID(uuidString: options.serviceUuid),
                let characteristic = UUID(uuidString: options.characteristicUuid)
            else {
                throw MeshTransportException("serviceUuid and characteristicUuid must be UUIDs")
            }
            self.manager.start(serviceUuid: CBUUID(nsuuid: service), characteristicUuid: CBUUID(nsuuid: characteristic))
        }

        AsyncFunction("stopAsync") {
            self.manager.stop()
        }

        AsyncFunction("sendAsync") { (linkId: String, base64Frame: String, promise: Promise) in
            guard let frame = Data(base64Encoded: base64Frame) else {
                promise.reject(MeshTransportException("frame is not valid base64"))
                return
            }
            self.manager.send(linkId: linkId, frame: frame) { error in
                if let error {
                    promise.reject(MeshTransportException(error))
                } else {
                    promise.resolve(nil)
                }
            }
        }

        AsyncFunction("disconnectAsync") { (linkId: String) in
            self.manager.disconnect(linkId: linkId)
        }

        AsyncFunction("getStateAsync") { () -> String in
            self.manager.currentState()
        }

        OnDestroy {
            self.manager.stop()
        }
    }

    func linkOpened(linkId: String, role: String, maxFrameSize: Int) {
        sendEvent("onLinkOpened", ["linkId": linkId, "role": role, "maxFrameSize": maxFrameSize])
    }

    func linkClosed(linkId: String, reason: String) {
        sendEvent("onLinkClosed", ["linkId": linkId, "reason": reason])
    }

    func frameReceived(linkId: String, data: Data) {
        sendEvent("onFrame", ["linkId": linkId, "data": data.base64EncodedString()])
    }

    func stateChanged(_ state: String) {
        sendEvent("onStateChanged", ["state": state])
    }

    func errorOccurred(_ message: String) {
        sendEvent("onError", ["message": message])
    }
}
