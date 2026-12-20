import CoreBluetooth
import Foundation

protocol MeshTransportListener: AnyObject {
    func linkOpened(linkId: String, role: String, maxFrameSize: Int)
    func linkClosed(linkId: String, reason: String)
    func frameReceived(linkId: String, data: Data)
    func stateChanged(_ state: String)
    func errorOccurred(_ message: String)
}

typealias WriteCompletion = (String?) -> Void

struct PendingWrite {
    let data: Data
    let completion: WriteCompletion
}

/// One write in flight per link: the next frame is only handed to the radio after the previous
/// write callback fires. This is the transport's flow control.
final class LinkQueue {
    private var items: [PendingWrite] = []
    private(set) var inFlight: PendingWrite?

    func enqueue(_ write: PendingWrite) {
        items.append(write)
    }

    func next() -> PendingWrite? {
        guard inFlight == nil, !items.isEmpty else { return nil }
        let write = items.removeFirst()
        inFlight = write
        return write
    }

    /// Puts the in-flight write back at the front so it is retried later.
    func retryLater() {
        guard let write = inFlight else { return }
        inFlight = nil
        items.insert(write, at: 0)
    }

    func complete(_ error: String?) {
        guard let finished = inFlight else { return }
        inFlight = nil
        finished.completion(error)
    }

    func failAll(_ reason: String) {
        complete(reason)
        let pending = items
        items.removeAll()
        pending.forEach { $0.completion(reason) }
    }
}

func describe(_ state: CBManagerState) -> String {
    switch state {
    case .poweredOn: return "poweredOn"
    case .poweredOff: return "poweredOff"
    case .unauthorized: return "unauthorized"
    case .unsupported: return "unsupported"
    case .resetting, .unknown: return "unknown"
    @unknown default: return "unknown"
    }
}

/// bitchat-style BLE mesh transport: every phone is simultaneously a GATT peripheral (advertising
/// the HumanHaunt service) and a GATT central (scanning for and connecting to peers). It moves
/// opaque frames only; the TypeScript mesh protocol does handshakes, dedup and relay.
final class BleMeshManager {
    static let centralPrefix = "c:"
    static let peripheralPrefix = "p:"

    private let queue = DispatchQueue(label: "humanhaunt.mesh")
    private weak var listener: MeshTransportListener?
    private var central: CentralRole?
    private var peripheral: PeripheralRole?

    init(listener: MeshTransportListener) {
        self.listener = listener
    }

    func start(serviceUuid: CBUUID, characteristicUuid: CBUUID) {
        queue.async {
            self.stopRoles(reason: "restarting")
            guard let listener = self.listener else { return }
            self.peripheral = PeripheralRole(
                queue: self.queue, listener: listener, serviceUuid: serviceUuid, characteristicUuid: characteristicUuid)
            self.central = CentralRole(
                queue: self.queue, listener: listener, serviceUuid: serviceUuid, characteristicUuid: characteristicUuid)
        }
    }

    func stop() {
        queue.async { self.stopRoles(reason: "stopped") }
    }

    func send(linkId: String, frame: Data, completion: @escaping WriteCompletion) {
        queue.async {
            let write = PendingWrite(data: frame, completion: completion)
            let isQueued: Bool
            if linkId.hasPrefix(Self.centralPrefix) {
                isQueued = self.central?.send(linkId: linkId, write: write) ?? false
            } else if linkId.hasPrefix(Self.peripheralPrefix) {
                isQueued = self.peripheral?.send(linkId: linkId, write: write) ?? false
            } else {
                isQueued = false
            }
            if !isQueued { completion("unknown link \(linkId)") }
        }
    }

    func disconnect(linkId: String) {
        queue.async {
            self.central?.disconnect(linkId: linkId)
            self.peripheral?.disconnect(linkId: linkId)
        }
    }

    func currentState() -> String {
        queue.sync { central.map { describe($0.state) } ?? "unknown" }
    }

    private func stopRoles(reason: String) {
        central?.stop(reason: reason)
        peripheral?.stop(reason: reason)
        central = nil
        peripheral = nil
    }
}
