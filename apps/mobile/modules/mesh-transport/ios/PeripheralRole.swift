import CoreBluetooth
import Foundation

/// Hosts the mesh GATT service and advertises it so other phones can connect to us.
final class PeripheralRole: NSObject, CBPeripheralManagerDelegate {
    private final class Link {
        let central: CBCentral
        let queue = LinkQueue()

        init(central: CBCentral) {
            self.central = central
        }
    }

    private let queue: DispatchQueue
    private weak var listener: MeshTransportListener?
    private let serviceUuid: CBUUID
    private let characteristicUuid: CBUUID
    private var manager: CBPeripheralManager!
    private var characteristic: CBMutableCharacteristic?
    private var links: [String: Link] = [:]

    init(queue: DispatchQueue, listener: MeshTransportListener, serviceUuid: CBUUID, characteristicUuid: CBUUID) {
        self.queue = queue
        self.listener = listener
        self.serviceUuid = serviceUuid
        self.characteristicUuid = characteristicUuid
        super.init()
        manager = CBPeripheralManager(delegate: self, queue: queue)
    }

    func stop(reason: String) {
        if manager.state == .poweredOn {
            manager.stopAdvertising()
            manager.removeAllServices()
        }
        for linkId in Array(links.keys) { close(linkId: linkId, reason: reason) }
    }

    func send(linkId: String, write: PendingWrite) -> Bool {
        guard let link = links[linkId] else { return false }
        link.queue.enqueue(write)
        pump(link)
        return true
    }

    /// iOS offers no API to drop a subscribed central; forget it so no more frames flow.
    func disconnect(linkId: String) {
        close(linkId: linkId, reason: "disconnected by app")
    }

    private func linkId(for central: CBCentral) -> String {
        BleMeshManager.peripheralPrefix + central.identifier.uuidString
    }

    private func close(linkId: String, reason: String) {
        guard let link = links.removeValue(forKey: linkId) else { return }
        link.queue.failAll("link closed: \(reason)")
        listener?.linkClosed(linkId: linkId, reason: reason)
    }

    private func pump(_ link: Link) {
        guard let characteristic, let write = link.queue.next() else { return }
        let isSent = manager.updateValue(write.data, for: characteristic, onSubscribedCentrals: [link.central])
        if isSent {
            link.queue.complete(nil)
            pump(link)
        } else {
            // Transmit queue is full; peripheralManagerIsReady(toUpdateSubscribers:) resumes us.
            link.queue.retryLater()
        }
    }

    private func publishService() {
        let meshCharacteristic = CBMutableCharacteristic(
            type: characteristicUuid,
            properties: [.write, .writeWithoutResponse, .notify],
            value: nil,
            permissions: [.writeable]
        )
        let service = CBMutableService(type: serviceUuid, primary: true)
        service.characteristics = [meshCharacteristic]
        characteristic = meshCharacteristic
        manager.add(service)
    }

    // MARK: CBPeripheralManagerDelegate

    func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
        if peripheral.state == .poweredOn {
            publishService()
        } else {
            for linkId in Array(links.keys) { close(linkId: linkId, reason: "bluetooth \(describe(peripheral.state))") }
        }
    }

    func peripheralManager(_ peripheral: CBPeripheralManager, didAdd service: CBService, error: Error?) {
        if let error {
            listener?.errorOccurred("Could not add GATT service: \(error.localizedDescription)")
            return
        }
        peripheral.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [serviceUuid]])
    }

    func peripheralManagerDidStartAdvertising(_ peripheral: CBPeripheralManager, error: Error?) {
        if let error { listener?.errorOccurred("BLE advertising failed: \(error.localizedDescription)") }
    }

    func peripheralManager(
        _ peripheral: CBPeripheralManager,
        central: CBCentral,
        didSubscribeTo characteristic: CBCharacteristic
    ) {
        let id = linkId(for: central)
        guard links[id] == nil else { return }
        links[id] = Link(central: central)
        listener?.linkOpened(linkId: id, role: "peripheral", maxFrameSize: central.maximumUpdateValueLength)
    }

    func peripheralManager(
        _ peripheral: CBPeripheralManager,
        central: CBCentral,
        didUnsubscribeFrom characteristic: CBCharacteristic
    ) {
        close(linkId: linkId(for: central), reason: "peer unsubscribed")
    }

    func peripheralManager(_ peripheral: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        for request in requests {
            let id = linkId(for: request.central)
            if request.characteristic.uuid == characteristicUuid, request.offset == 0,
                let data = request.value, links[id] != nil {
                listener?.frameReceived(linkId: id, data: data)
            }
        }
        if let first = requests.first {
            peripheral.respond(to: first, withResult: .success)
        }
    }

    func peripheralManagerIsReady(toUpdateSubscribers peripheral: CBPeripheralManager) {
        links.values.forEach { pump($0) }
    }
}
